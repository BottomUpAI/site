// Claude Code PreToolUse hook for Edit, MultiEdit and Write: refuses any
// change to Nathan's posts and pages other than adding or removing tags, or
// changing About's resume link (see guard.mjs). It works out the whole file before and after the proposed change
// and asks allowedChange.
//
// Exit 0 lets the tool run; exit 2 blocks it and shows stderr to the model.
// Any other exit would let the tool run, so every failure here is turned into
// exit 2: once a file is inside a guarded folder, doubt means no. The hook lets
// a change through without checking only when the file is outside every site
// checkout, or outside the guarded folders.
import { readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

// Loaded inside the try below, not by a static import: if guard.mjs is missing
// or broken, a static import would make Node exit 1, which lets the tool run.
let RULE, allowedChange, findSiteRoot, guardedPath, realPath, repoRelative, untouchedPath;

const refuse = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};

/** `text` with `from` replaced by `to`: every occurrence, or exactly one. */
function replace(text, from, to, all, file) {
  if (from === "") refuse(`Refused: an edit to ${file} with an empty old_string can't be checked. ${RULE}`);
  const parts = text.split(from);
  if (parts.length === 1) refuse(`Refused: ${file} does not contain the text to replace, so the change can't be checked. ${RULE}`);
  if (!all && parts.length > 2) refuse(`Refused: the text to replace appears more than once in ${file}, so the change can't be checked. ${RULE}`);
  return all ? parts.join(to) : parts[0] + to + parts.slice(1).join(from);
}

function readOrNull(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function main() {
  ({ RULE, allowedChange, findSiteRoot, guardedPath, realPath, repoRelative, untouchedPath } = await import("./guard.mjs"));
  let input;
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    refuse("Refused: the authorship guard could not read the tool call.");
  }
  const tool = input?.tool_name;
  const args = input?.tool_input ?? {};
  const given = args.file_path;
  if (typeof given !== "string" || given === "") refuse(`Refused: the authorship guard found no file_path in the ${tool} call.`);
  const file = isAbsolute(given) ? given : resolve(typeof input.cwd === "string" ? input.cwd : process.cwd(), given);

  const root = findSiteRoot(file);
  if (root === null || !guardedPath(root, file)) process.exit(0);
  if (untouchedPath(root, file)) refuse(`Refused: ${given} is his daily line; no agent changes it, not even by a tag.`);

  const real = realPath(file);
  const before = readOrNull(real);
  if (before === null) refuse(`Refused: ${given} would be a new file in Nathan's writing. ${RULE}`);

  let after;
  switch (tool) {
    case "Write":
      if (typeof args.content !== "string") refuse(`Refused: the Write to ${given} has no content.`);
      after = args.content;
      break;
    case "Edit":
      if (typeof args.old_string !== "string" || typeof args.new_string !== "string") refuse(`Refused: the Edit to ${given} is missing old_string or new_string.`);
      after = replace(before, args.old_string, args.new_string, args.replace_all === true, given);
      break;
    case "MultiEdit":
      if (!Array.isArray(args.edits)) refuse(`Refused: the MultiEdit to ${given} has no edits.`);
      after = before;
      for (const edit of args.edits) {
        if (typeof edit?.old_string !== "string" || typeof edit?.new_string !== "string") refuse(`Refused: an edit to ${given} is missing old_string or new_string.`);
        after = replace(after, edit.old_string, edit.new_string, edit.replace_all === true, given);
      }
      break;
    default:
      refuse(`Refused: the authorship guard can't check a ${tool} call on ${given}. ${RULE}`);
  }

  if (!allowedChange(before, after, repoRelative(root, file))) refuse(`Refused: this changes Nathan's words in ${given}. ${RULE}`);
  process.exit(0);
}

try {
  await main();
} catch (error) {
  refuse(`Refused: the authorship guard failed (${error?.message ?? error}), so the change is not allowed.`);
}
