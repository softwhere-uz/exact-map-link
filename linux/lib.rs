//! exact-map-link on the Linux host, whose own `openURL` has no browser to open a page in: it hands
//! the target's https page to the desktop's opener (`xdg-open`), and answers `failed` where there
//! is none (a kiosk or headless display). Linux has no map apps to try first. Under the agent
//! nothing opens: the page is journaled and answered as opened.

use exact_painted::package::{json, Context, Json, Package, Reply};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// How long the opener has to refuse. One still running by then is the browser itself.
const REFUSES_WITHIN: Duration = Duration::from_secs(3);
const POLL: Duration = Duration::from_millis(50);

/// The session's instance.
pub struct MapLink {
    context: Context,
}

/// Only a web page leaves the app: an absolute https or http URL.
fn is_page(url: &str) -> bool {
    url.starts_with("https://") || url.starts_with("http://")
}

/// Whether `program` took `url`: it exited well, or is still running after `REFUSES_WITHIN`.
fn opens(program: &str, url: &str) -> bool {
    let spawned = Command::new(program)
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    let Ok(mut child) = spawned else {
        return false;
    };
    let until = Instant::now() + REFUSES_WITHIN;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return status.success(),
            Ok(None) if Instant::now() < until => std::thread::sleep(POLL),
            Ok(None) => {
                // Reap it when it ends.
                std::thread::spawn(move || child.wait());
                return true;
            }
            Err(_) => return false,
        }
    }
}

impl Package for MapLink {
    fn new(context: Context) -> Self {
        MapLink { context }
    }

    fn later(&mut self, name: &str, args: &Json, _preferred: Option<&Json>, reply: Reply) {
        if name != "openMapLink" {
            return reply.error("NotSupportedError", None);
        }
        let url = args["webUrl"].as_str().unwrap_or_default().to_string();
        if !is_page(&url) {
            // An answer, not an error: a failed mutation never runs its `then`, so the app would
            // hear nothing.
            self.context.log("openMapLink needs an https webUrl on Linux");
            return reply.send(json!({ "via": "failed", "url": "" }));
        }
        if self.context.agent() {
            // The page's address holds the place, so the journal leaves it out.
            self.context.log("web https (agent: not launched)");
            return reply.send(json!({ "via": "web", "url": url }));
        }
        std::thread::spawn(move || {
            if opens("xdg-open", &url) {
                reply.send(json!({ "via": "web", "url": url }));
            } else {
                reply.send(json!({ "via": "failed", "url": "" }));
            }
        });
    }
}
