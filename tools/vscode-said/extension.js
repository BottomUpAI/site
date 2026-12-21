// Hover over <!-- quote:<uuid> --> in Markdown to see the agent text it stands for.
// CommonJS wrapper: the logic lives in hover.mjs, loaded with a dynamic import.
const vscode = require("vscode");

exports.activate = (context) => {
  context.subscriptions.push(
    vscode.languages.registerHoverProvider("markdown", {
      async provideHover(document, position) {
        const { tagAt, hoverFor } = await import("./hover.mjs");
        const tag = tagAt(document.lineAt(position.line).text, position.character);
        if (!tag) return undefined;
        const text = new vscode.MarkdownString(hoverFor(document.uri.fsPath, tag.id));
        // The entry is agent text: never let it run commands or inject HTML.
        text.isTrusted = false;
        text.supportHtml = false;
        const range = new vscode.Range(position.line, tag.start, position.line, tag.end);
        return new vscode.Hover(text, range);
      },
    }),
  );
};

exports.deactivate = () => {};
