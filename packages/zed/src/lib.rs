use zed_extension_api::{self as zed, settings::LspSettings, LanguageServerId, Result};

struct DacExtension;

const SERVER_ID: &str = "dac";

const NOT_FOUND: &str = "dac-lsp not found. Set `lsp.dac.binary.path` in Zed settings (to `dac-lsp`, or to `node` with `arguments` [\"/path/to/design-to-code/packages/lsp/bin/dac-lsp.mjs\"]), put `dac-lsp` on your PATH, or open the design-to-code repo after `pnpm install` (it has packages/lsp/bin/dac-lsp.mjs).";

const SCRIPT: &str = "packages/lsp/bin/dac-lsp.mjs";

impl DacExtension {
    fn launch(
        &self,
        worktree: &zed::Worktree,
        configured: Option<String>,
    ) -> Result<(String, Vec<String>)> {
        if let Some(path) = configured {
            return Ok((path, vec![]));
        }
        if let Some(path) = worktree.which("dac-lsp") {
            return Ok((path, vec![]));
        }
        if worktree.read_text_file("node_modules/.bin/dac-lsp").is_ok() {
            let local = format!("{}/node_modules/.bin/dac-lsp", worktree.root_path());
            return Ok((local, vec![]));
        }
        if worktree.read_text_file(SCRIPT).is_ok() {
            let script = format!("{}/{}", worktree.root_path(), SCRIPT);
            return Ok((zed::node_binary_path()?, vec![script]));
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

        let (command, launch_args) = self.launch(worktree, path)?;
        let mut args = if launch_args.is_empty() {
            arguments.unwrap_or_default()
        } else {
            launch_args
        };
        if !args.iter().any(|a| a == "--stdio") {
            args.push("--stdio".to_string());
        }

        Ok(zed::Command {
            command,
            args,
            env: env.unwrap_or_default().into_iter().collect(),
        })
    }
}

zed::register_extension!(DacExtension);
