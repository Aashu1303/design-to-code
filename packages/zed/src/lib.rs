use zed_extension_api::{self as zed, settings::LspSettings, LanguageServerId, Result};

struct DacExtension;

const SERVER_ID: &str = "dac";

const NOT_FOUND: &str = "dac-lsp not found. Install it from the design-to-code repo (`pnpm install` in the project, which provides node_modules/.bin/dac-lsp), put `dac-lsp` on your PATH, or set `lsp.dac.binary.path` in Zed settings.";

impl DacExtension {
    fn binary_path(&self, worktree: &zed::Worktree, configured: Option<String>) -> Result<String> {
        if let Some(path) = configured {
            return Ok(path);
        }
        if let Some(path) = worktree.which("dac-lsp") {
            return Ok(path);
        }
        let local = format!("{}/node_modules/.bin/dac-lsp", worktree.root_path());
        if worktree.read_text_file("node_modules/.bin/dac-lsp").is_ok() {
            return Ok(local);
        }
        Err(NOT_FOUND.to_string())
    }
}

impl zed::Extension for DacExtension {
    fn new() -> Self {
        DacExtension
    }

    fn language_server_command(
        &mut self,
        _language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<zed::Command> {
        let binary = LspSettings::for_worktree(SERVER_ID, worktree)
            .ok()
            .and_then(|settings| settings.binary);
        let (path, arguments, env) = match binary {
            Some(b) => (b.path, b.arguments, b.env),
            None => (None, None, None),
        };

        let mut args = arguments.unwrap_or_default();
        if !args.iter().any(|a| a == "--stdio") {
            args.push("--stdio".to_string());
        }

        Ok(zed::Command {
            command: self.binary_path(worktree, path)?,
            args,
            env: env.unwrap_or_default().into_iter().collect(),
        })
    }
}

zed::register_extension!(DacExtension);
