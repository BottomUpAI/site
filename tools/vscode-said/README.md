# said

Hover a `<!-- quote:<uuid> -->` tag in a Markdown post to see the store entry it stands for (by, model, source, made, and the first 20 lines of the text). The store is found by walking up from the open file to the folder that holds `content/store/`, so it works in the main checkout and in worktrees.

Install: `cd tools/vscode-said && npx @vscode/vsce package --allow-missing-repository && code --install-extension said-0.1.0.vsix`
