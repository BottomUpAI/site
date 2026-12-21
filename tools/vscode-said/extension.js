// Hover over <!-- quote:<uuid> --> in Markdown to see the agent text it stands for.
// CommonJS wrapper: the logic lives in hover.mjs, loaded with a dynamic import.
const vscode = require("vscode");

exports.activate = (context) => {
  context.subscriptions.push(
    vscode.languages.registerHoverProvider("markdown", {
      async provideHover(document, position) {
        const { tagAt, hoverFor } = await import("./hover.mjs");
        const id = tagAt(document.lineAt(position.line).text, position.character);
        if (!id) return undefined;
        return new vscode.Hover(new vscode.MarkdownString(hoverFor(document.uri.fsPath, id)));
      },
    }),
  );
};

exports.deactivate = () => {};
