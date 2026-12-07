//! Optional REST API for the headless engine: `mapreach serve`.
//!
//! Security: every endpoint except `/api/v1/health` needs
//! `Authorization: Bearer <token>`. A token is required to start the server at
//! all, so a server with no token never runs. Bind to loopback by default; a
//! container needs `--bind 0.0.0.0:<port>` and must be published on the host
//! as `-p 127.0.0.1:8080:8080` to stay local.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio_util::sync::CancellationToken;

use crate::engine::{RunOptions, run_job};
use crate::events::Emit;
use crate::plugins::{Config, ExportContext, LeadSource, run_export};
use crate::store::{JobParams, JobRow, Store};

/// Minimum token length. Shorter tokens are refused at startup.
pub const MIN_TOKEN_LEN: usize = 16;

/// Per-job control handle for a running scan.
struct Running {
    cancel: CancellationToken,
    cancel_requested: Arc<AtomicBool>,
}

#[derive(Clone)]
pub struct ApiState {
    pub store: Arc<Store>,
    token: Arc<String>,
    running: Arc<Mutex<HashMap<String, Running>>>,
}

impl ApiState {
    pub fn new(store: Arc<Store>, token: String) -> Self {
        Self {
            store,
            token: Arc::new(token),
            running: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

/// Build the router. Exposed so tests can drive it without a socket.
pub fn router(state: ApiState) -> Router {
    Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/jobs", get(list_jobs).post(create_job))
        .route("/api/v1/jobs/{id}", get(get_job))
        .route("/api/v1/jobs/{id}/pause", post(pause_job))
        .route("/api/v1/jobs/{id}/resume", post(resume_job))
        .route("/api/v1/jobs/{id}/cancel", post(cancel_job))
        .route("/api/v1/jobs/{id}/download", get(download_job))
        .with_state(state)
}

/// Start the server. Refuses to start without a token of at least MIN_TOKEN_LEN.
pub async fn serve(
    store: Arc<Store>,
    bind: SocketAddr,
    token: Option<String>,
) -> anyhow::Result<()> {
    let token = token.unwrap_or_default();
    if token.len() < MIN_TOKEN_LEN {
        anyhow::bail!(
            "serve needs a token of at least {MIN_TOKEN_LEN} characters (--token or MAPREACH_TOKEN)"
        );
    }
    let listener = tokio::net::TcpListener::bind(bind).await?;
    eprintln!("mapreach API on http://{bind} (health: /api/v1/health)");
    axum::serve(listener, router(ApiState::new(store, token))).await?;
    Ok(())
}

/// Constant-time comparison so the token cannot be guessed by timing.
fn token_matches(given: &str, expected: &str) -> bool {
    let (a, b) = (given.as_bytes(), expected.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn authorised(state: &ApiState, headers: &HeaderMap) -> bool {
    let Some(value) = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
    else {
        return false;
    };
    match value.strip_prefix("Bearer ") {
        Some(given) => token_matches(given, &state.token),
        None => false,
    }
}

fn error(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({ "error": message.into() }))).into_response()
}

/// Returns a 401 response when the request is not authorised.
fn guard(state: &ApiState, headers: &HeaderMap) -> Option<Response> {
    if authorised(state, headers) {
        None
    } else {
        Some(error(
            StatusCode::UNAUTHORIZED,
            "missing or wrong bearer token",
        ))
    }
}

async fn health() -> Json<Value> {
    Json(json!({ "status": "ok", "version": env!("CARGO_PKG_VERSION") }))
}

fn job_json(store: &Store, job: &JobRow) -> anyhow::Result<Value> {
    let s = store.summary(&job.id)?;
    Ok(json!({
        "id": job.id,
        "name": job.name,
        "status": job.status,
        "keywords": job.params.keywords,
        "summary": {
            "places": s.places,
            "with_email": s.with_email,
            "with_phone": s.with_phone,
            "tiles_done": s.tiles_done,
            "tiles_total": s.tiles_total,
        }
    }))
}

async fn list_jobs(State(state): State<ApiState>, headers: HeaderMap) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    match state.store.jobs() {
        Ok(jobs) => {
            let mut out = Vec::with_capacity(jobs.len());
            for j in &jobs {
                match job_json(&state.store, j) {
                    Ok(v) => out.push(v),
                    Err(e) => return error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
                }
            }
            Json(Value::Array(out)).into_response()
        }
        Err(e) => error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

async fn get_job(
    State(state): State<ApiState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    match state.store.job(&id) {
        Ok(Some(job)) => match job_json(&state.store, &job) {
            Ok(v) => Json(v).into_response(),
            Err(e) => error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
        },
        Ok(None) => error(StatusCode::NOT_FOUND, format!("no job {id}")),
        Err(e) => error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

#[derive(Deserialize)]
pub struct CreateJob {
    pub keywords: Vec<String>,
    pub lat: f64,
    pub lon: f64,
    #[serde(default = "default_radius")]
    pub radius_m: f64,
    #[serde(default = "default_zoom")]
    pub zoom: u32,
    #[serde(default = "default_lang")]
    pub lang: String,
    #[serde(default = "default_true")]
    pub enrich: bool,
    #[serde(default = "default_minutes")]
    pub max_minutes: u64,
    #[serde(default)]
    pub name: String,
}

fn default_radius() -> f64 {
    2000.0
}
fn default_zoom() -> u32 {
    15
}
fn default_lang() -> String {
    "en".into()
}
fn default_true() -> bool {
    true
}
fn default_minutes() -> u64 {
    30
}

/// Check a request before anything is stored or started. Returns the reason on failure.
pub fn validate(req: &CreateJob) -> Result<(), String> {
    if req.keywords.is_empty() || req.keywords.len() > 50 {
        return Err("keywords must have 1 to 50 entries".into());
    }
    if req.keywords.iter().any(|k| k.trim().is_empty()) {
        return Err("keywords must not be blank".into());
    }
    if !(-90.0..=90.0).contains(&req.lat) {
        return Err("lat must be between -90 and 90".into());
    }
    if !(-180.0..=180.0).contains(&req.lon) {
        return Err("lon must be between -180 and 180".into());
    }
    if !(100.0..=50_000.0).contains(&req.radius_m) {
        return Err("radius_m must be between 100 and 50000".into());
    }
    if !(3..=1440).contains(&req.max_minutes) {
        return Err("max_minutes must be between 3 and 1440".into());
    }
    Ok(())
}

/// Start a job's engine in the background and register its cancel handle.
fn spawn_run(state: &ApiState, job_id: String) {
    let cancel = CancellationToken::new();
    let cancel_requested = Arc::new(AtomicBool::new(false));
    state
        .running
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(
            job_id.clone(),
            Running {
                cancel: cancel.clone(),
                cancel_requested: cancel_requested.clone(),
            },
        );

    let store = state.store.clone();
    let running = state.running.clone();
    tokio::spawn(async move {
        let emit: Emit = Arc::new(|_| {});
        let _ = run_job(store.clone(), &job_id, emit, cancel, RunOptions::default()).await;
        // A cancel request wins over the paused status the engine wrote.
        if cancel_requested.load(Ordering::SeqCst) {
            let _ = store.set_job_status(&job_id, "cancelled");
        }
        running
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&job_id);
    });
}

fn is_running(state: &ApiState, id: &str) -> bool {
    state
        .running
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .contains_key(id)
}

async fn create_job(
    State(state): State<ApiState>,
    headers: HeaderMap,
    body: Result<Json<CreateJob>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    let Json(req) = match body {
        Ok(b) => b,
        Err(e) => return error(StatusCode::BAD_REQUEST, e.body_text()),
    };
    if let Err(reason) = validate(&req) {
        return error(StatusCode::BAD_REQUEST, reason);
    }
    let id = format!(
        "{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
    );
    let name = if req.name.is_empty() {
        req.keywords.join(", ")
    } else {
        req.name.clone()
    };
    let job = JobRow {
        id: id.clone(),
        name,
        date: id.clone(),
        status: "pending".into(),
        params: JobParams {
            keywords: req.keywords,
            lat: req.lat,
            lon: req.lon,
            radius_m: req.radius_m,
            zoom: req.zoom,
            lang: req.lang,
            enrich: req.enrich,
            proxies: Vec::new(),
            max_minutes: req.max_minutes,
        },
    };
    if let Err(e) = state.store.create_job(&job) {
        return error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
    }
    spawn_run(&state, id.clone());
    (
        StatusCode::ACCEPTED,
        Json(json!({ "id": id, "status": "pending" })),
    )
        .into_response()
}

async fn pause_job(
    State(state): State<ApiState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    let map = state.running.lock().unwrap_or_else(|e| e.into_inner());
    match map.get(&id) {
        Some(r) => {
            r.cancel.cancel();
            (
                StatusCode::ACCEPTED,
                Json(json!({ "id": id, "status": "pausing" })),
            )
                .into_response()
        }
        None => error(StatusCode::CONFLICT, "job is not running"),
    }
}

async fn cancel_job(
    State(state): State<ApiState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    let map = state.running.lock().unwrap_or_else(|e| e.into_inner());
    match map.get(&id) {
        Some(r) => {
            r.cancel_requested.store(true, Ordering::SeqCst);
            r.cancel.cancel();
            (
                StatusCode::ACCEPTED,
                Json(json!({ "id": id, "status": "cancelling" })),
            )
                .into_response()
        }
        None => error(StatusCode::CONFLICT, "job is not running"),
    }
}

async fn resume_job(
    State(state): State<ApiState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    match state.store.job(&id) {
        Ok(Some(job)) => {
            if job.status == "completed" {
                return error(StatusCode::CONFLICT, "job is already completed");
            }
            if is_running(&state, &id) {
                return error(StatusCode::CONFLICT, "job is already running");
            }
            spawn_run(&state, id.clone());
            (
                StatusCode::ACCEPTED,
                Json(json!({ "id": id, "status": "running" })),
            )
                .into_response()
        }
        Ok(None) => error(StatusCode::NOT_FOUND, format!("no job {id}")),
        Err(e) => error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

#[derive(Deserialize)]
pub struct DownloadQuery {
    #[serde(default = "default_format")]
    pub format: String,
}

fn default_format() -> String {
    "csv".into()
}

async fn download_job(
    State(state): State<ApiState>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
) -> Response {
    if let Some(r) = guard(&state, &headers) {
        return r;
    }
    // Only file exporters over HTTP: a webhook would send leads somewhere the caller did not name.
    let (ext, content_type) = match q.format.as_str() {
        "csv" => ("csv", "text/csv; charset=utf-8"),
        "json" => ("json", "application/json"),
        "ndjson" => ("ndjson", "application/x-ndjson"),
        _ => {
            return error(
                StatusCode::BAD_REQUEST,
                "format must be csv, json or ndjson",
            );
        }
    };
    match state.store.job(&id) {
        Ok(Some(_)) => {}
        Ok(None) => return error(StatusCode::NOT_FOUND, format!("no job {id}")),
        Err(e) => return error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let path = std::env::temp_dir().join(format!(
        "mapreach-download-{}-{nanos}.{ext}",
        std::process::id()
    ));
    let result = async {
        let source = LeadSource::new(&state.store, &id)?;
        let ctx = ExportContext {
            config: Config::new(),
            file_path: Some(path.clone()),
        };
        run_export(ext, &source, &ctx).await?;
        anyhow::Ok(tokio::fs::read(&path).await?)
    }
    .await;
    let _ = tokio::fs::remove_file(&path).await;
    match result {
        Ok(bytes) => ([(header::CONTENT_TYPE, content_type)], bytes).into_response(),
        Err(e) => error(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::place::Place;
    use axum::body::{Body, to_bytes};
    use axum::http::Request;
    use tower::ServiceExt;

    const TOKEN: &str = "test-token-0123456789";

    fn state() -> ApiState {
        ApiState::new(Arc::new(Store::in_memory().unwrap()), TOKEN.into())
    }

    async fn call(
        app: Router,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&str>,
    ) -> (StatusCode, Vec<u8>) {
        let mut req = Request::builder().method(method).uri(uri);
        if let Some(t) = token {
            req = req.header(header::AUTHORIZATION, format!("Bearer {t}"));
        }
        let req = match body {
            Some(b) => req
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(b.to_string()))
                .unwrap(),
            None => req.body(Body::empty()).unwrap(),
        };
        let resp = app.oneshot(req).await.unwrap();
        let status = resp.status();
        let bytes = to_bytes(resp.into_body(), usize::MAX)
            .await
            .unwrap()
            .to_vec();
        (status, bytes)
    }

    #[tokio::test]
    async fn health_needs_no_token() {
        let (status, body) = call(router(state()), "GET", "/api/v1/health", None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert!(String::from_utf8_lossy(&body).contains("\"ok\""));
    }

    #[tokio::test]
    async fn jobs_refuse_a_missing_or_wrong_token() {
        let app = router(state());
        assert_eq!(
            call(app.clone(), "GET", "/api/v1/jobs", None, None).await.0,
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            call(app.clone(), "GET", "/api/v1/jobs", Some("wrong"), None)
                .await
                .0,
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            call(app, "GET", "/api/v1/jobs", Some(TOKEN), None).await.0,
            StatusCode::OK
        );
    }

    #[tokio::test]
    async fn empty_job_list() {
        let (status, body) = call(router(state()), "GET", "/api/v1/jobs", Some(TOKEN), None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(String::from_utf8_lossy(&body), "[]");
    }

    #[tokio::test]
    async fn unknown_job_is_404() {
        let (status, _) = call(
            router(state()),
            "GET",
            "/api/v1/jobs/nope",
            Some(TOKEN),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn bad_latitude_is_400_and_stores_nothing() {
        let st = state();
        let body = r#"{"keywords":["cafe"],"lat":123.0,"lon":55.0}"#;
        let (status, resp) = call(
            router(st.clone()),
            "POST",
            "/api/v1/jobs",
            Some(TOKEN),
            Some(body),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert!(String::from_utf8_lossy(&resp).contains("lat"));
        assert!(st.store.jobs().unwrap().is_empty());
    }

    #[tokio::test]
    async fn validation_rules() {
        let ok = CreateJob {
            keywords: vec!["cafe".into()],
            lat: 25.0,
            lon: 55.0,
            radius_m: 2000.0,
            zoom: 15,
            lang: "en".into(),
            enrich: true,
            max_minutes: 30,
            name: String::new(),
        };
        assert!(validate(&ok).is_ok());
        let mut bad = ok.clone_for_test();
        bad.keywords = vec![];
        assert!(validate(&bad).is_err());
        let mut bad = ok.clone_for_test();
        bad.radius_m = 10.0;
        assert!(validate(&bad).is_err());
        let mut bad = ok.clone_for_test();
        bad.lon = 181.0;
        assert!(validate(&bad).is_err());
    }

    #[tokio::test]
    async fn download_returns_seeded_leads_as_csv() {
        let st = state();
        st.store
            .create_job(&JobRow {
                id: "j1".into(),
                name: "test".into(),
                date: "j1".into(),
                status: "paused".into(),
                params: JobParams {
                    keywords: vec!["cafe".into()],
                    lat: 25.0,
                    lon: 55.0,
                    radius_m: 2000.0,
                    zoom: 15,
                    lang: "en".into(),
                    enrich: false,
                    proxies: vec![],
                    max_minutes: 30,
                },
            })
            .unwrap();
        seed_place(&st.store, "j1", "cafe", "0x1:0xa", "Seeded Cafe").unwrap();
        let (status, body) = call(
            router(st),
            "GET",
            "/api/v1/jobs/j1/download?format=csv",
            Some(TOKEN),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(String::from_utf8_lossy(&body).contains("Seeded Cafe"));
    }

    #[tokio::test]
    async fn download_refuses_webhook_format() {
        let st = state();
        st.store
            .create_job(&JobRow {
                id: "j2".into(),
                name: "t".into(),
                date: "j2".into(),
                status: "paused".into(),
                params: JobParams {
                    keywords: vec!["x".into()],
                    lat: 0.0,
                    lon: 0.0,
                    radius_m: 2000.0,
                    zoom: 15,
                    lang: "en".into(),
                    enrich: false,
                    proxies: vec![],
                    max_minutes: 30,
                },
            })
            .unwrap();
        let (status, _) = call(
            router(st),
            "GET",
            "/api/v1/jobs/j2/download?format=webhook",
            Some(TOKEN),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn pause_and_cancel_refuse_when_not_running() {
        let st = state();
        let (s1, _) = call(
            router(st.clone()),
            "POST",
            "/api/v1/jobs/none/pause",
            Some(TOKEN),
            None,
        )
        .await;
        let (s2, _) = call(
            router(st),
            "POST",
            "/api/v1/jobs/none/cancel",
            Some(TOKEN),
            None,
        )
        .await;
        assert_eq!(s1, StatusCode::CONFLICT);
        assert_eq!(s2, StatusCode::CONFLICT);
    }

    #[test]
    fn token_comparison() {
        assert!(token_matches("abc", "abc"));
        assert!(!token_matches("abc", "abd"));
        assert!(!token_matches("ab", "abc"));
    }

    #[tokio::test]
    async fn serve_refuses_a_short_token() {
        let st = Arc::new(Store::in_memory().unwrap());
        let err = serve(st, "127.0.0.1:0".parse().unwrap(), Some("short".into()))
            .await
            .err()
            .expect("must refuse");
        assert!(err.to_string().contains("at least"));
    }

    /// Clone helper so each test can change one field.
    trait CloneForTest {
        fn clone_for_test(&self) -> CreateJob;
    }
    impl CloneForTest for CreateJob {
        fn clone_for_test(&self) -> CreateJob {
            CreateJob {
                keywords: self.keywords.clone(),
                lat: self.lat,
                lon: self.lon,
                radius_m: self.radius_m,
                zoom: self.zoom,
                lang: self.lang.clone(),
                enrich: self.enrich,
                max_minutes: self.max_minutes,
                name: self.name.clone(),
            }
        }
    }

    fn seed_place(
        store: &Store,
        job: &str,
        keyword: &str,
        data_id: &str,
        title: &str,
    ) -> anyhow::Result<()> {
        let p = Place {
            data_id: data_id.into(),
            title: title.into(),
            ..Default::default()
        };
        store.add_place(job, keyword, &p)?;
        Ok(())
    }
}
