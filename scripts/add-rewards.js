/**
 * Add gold/exp rewards to all game files.
 * Run with: node scripts/add-rewards.js
 */
const fs = require("fs");
const path = require("path");

const GAMES_DIR = path.join(__dirname, "..", "app", "game");
const STORAGE_PATH = "../../../utils/storage";

// Files that use @ alias for storage import
const AT_ALIAS_FILES = new Set(["popstar", "pipes", "spotdiff"]);

function getStoragePath(gameName) {
  return AT_ALIAS_FILES.has(gameName) ? "@/utils/storage" : STORAGE_PATH;
}

function processFile(filePath) {
  const gameName = path.basename(path.dirname(filePath));
  let content = fs.readFileSync(filePath, "utf-8");

  if (!content.includes("GameResultOverlay")) {
    return { skipped: true, reason: "no GameResultOverlay" };
  }

  if (content.includes("rewardGivenRef")) {
    return { skipped: true, reason: "already processed" };
  }

  let modified = false;

  // ── Step 1: Add import ──────────────────────────────────────────
  const storagePath = getStoragePath(gameName);

  if (!content.includes("addGameReward")) {
    const storageImportRegex = new RegExp(
      `import\\s+\\{([^}]+)\\}\\s+from\\s+["'].*\\/utils\\/storage["']`,
    );
    const match = content.match(storageImportRegex);

    if (match) {
      // Extend existing storage import
      const newImport = match[0].replace(
        /\}\s+from/,
        ", addGameReward } from",
      );
      content = content.replace(match[0], newImport);
    } else {
      // Add new import - find the last import line
      const lines = content.split("\n");
      let lastImportIdx = -1;
      for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trim();
        if (
          trimmed.startsWith("import ") ||
          (trimmed.startsWith("} from") && lines[i].includes("import")) ||
          trimmed.startsWith("const ") &&
          trimmed.includes("require(")
        ) {
          lastImportIdx = i;
        }
      }
      // Also check for require() style imports (images, sounds)
      for (let i = 0; i < lines.length; i++) {
        if (
          lines[i].includes("require(") &&
          !lines[i].includes("//") &&
          lines[i].includes("=")
        ) {
          lastImportIdx = Math.max(lastImportIdx, i);
        }
      }

      if (lastImportIdx >= 0) {
        lines.splice(
          lastImportIdx + 1,
          0,
          `import { addGameReward } from "${storagePath}";`,
        );
        content = lines.join("\n");
      }
    }
    modified = true;
  }

  // ── Step 2: Add rewardGivenRef ──────────────────────────────────
  if (!content.includes("rewardGivenRef")) {
    // Find the component function and insert ref after the last useRef/useState
    // Look for the pattern: const [xxx, setXxx] = useState( or const xxx = useRef(
    const fnMatch = content.match(
      /export\s+default\s+function\s+(\w+)/,
    );
    if (fnMatch) {
      const fnName = fnMatch[1];
      const fnStart = content.indexOf(fnMatch[0]);

      // Find all useRef lines in the component
      const fnBody = content.slice(fnStart);
      const fnBodyLines = fnBody.split("\n");

      let lastRefOrStateLine = -1;
      for (let i = 0; i < fnBodyLines.length; i++) {
        const line = fnBodyLines[i].trim();
        if (
          line.includes("useRef(") ||
          line.includes("useState(") ||
          (line.includes("useReducer(") && i < 30)
        ) {
          lastRefOrStateLine = i;
        }
        // Stop if we hit useEffect or useCallback or similar
        if (
          i > lastRefOrStateLine + 5 &&
          (line.startsWith("useEffect(") ||
            line.startsWith("const ") && line.includes("useCallback"))
        ) {
          break;
        }
      }

      if (lastRefOrStateLine >= 0) {
        const targetLine = fnBodyLines[lastRefOrStateLine];
        const indent = targetLine.match(/^(\s*)/)[1];

        // Find this line in the original content
        const absIdx =
          fnStart +
          fnBodyLines.slice(0, lastRefOrStateLine).join("\n").length +
          (lastRefOrStateLine > 0 ? 1 : 0);

        const before = content.slice(0, absIdx + fnBodyLines[lastRefOrStateLine].length + 1);
        const after = content.slice(absIdx + fnBodyLines[lastRefOrStateLine].length + 1);

        content =
          before +
          `${indent}const rewardGivenRef = useRef(false);\n` +
          after;
        modified = true;
      }
    }
  }

  // ── Step 3: Add useEffect to call addGameReward ─────────────────
  if (!content.includes("addGameReward(")) {
    // Find the rewardGivenRef line and add useEffect after it
    const refLineIdx = content
      .split("\n")
      .findIndex((line) => line.includes("rewardGivenRef = useRef(false)"));
    if (refLineIdx >= 0) {
      const lines = content.split("\n");
      const indent = lines[refLineIdx].match(/^(\s*)/)[1];

      // Detect what triggers game end
      const hasWinner = /\bwinner\b/.test(content);
      const hasGameOver = /\bgameOver\b/.test(content);
      const hasStatus = /\bstatus\b/.test(content) && content.includes('"won"');
      const hasGameState = /\bgameState\b/.test(content);
      const hasWon = /\bwon\b/.test(content);
      const hasGameWon = /\bgameWon\b/.test(content);

      // Build the watch variable and effect
      let watchVars = [];
      let condition;

      if (hasWinner) {
        watchVars.push("winner");
        condition = "winner && !rewardGivenRef.current";
      }
      if (hasGameOver) {
        if (!condition) {
          watchVars.push("gameOver");
          condition = "gameOver && !rewardGivenRef.current";
        }
      }
      if (!condition && hasWon) {
        watchVars.push("won");
        condition = "won && !rewardGivenRef.current";
      }
      if (!condition && hasGameWon) {
        watchVars.push("gameWon");
        condition = "gameWon && !rewardGivenRef.current";
      }
      if (!condition && hasStatus && gameName === "brickclear") {
        watchVars.push("status");
        condition = '(status === "won" || status === "failed") && !rewardGivenRef.current';
      }
      if (!condition && gameName === "codeandcode") {
        watchVars.push("state.status");
        condition = '(state.status === "won" || state.status === "lost") && !rewardGivenRef.current';
      }
      if (!condition && gameName === "doggodog") {
        watchVars.push("state.status");
        condition = '(state.status === "won" || state.status === "lost") && !rewardGivenRef.current';
      }
      if (!condition && gameName === "chengyu") {
        watchVars.push("modal");
        condition = 'modal && !rewardGivenRef.current';
      }
      if (!condition && gameName === "blackjack") {
        watchVars.push("showOverlay", "onlineState.round");
        condition = '(showOverlay || onlineState.round === "over") && !rewardGivenRef.current';
      }
      if (!condition) {
        // Generic fallback: watch gameOver or won
        if (hasGameOver) {
          watchVars.push("gameOver");
          condition = "gameOver && !rewardGivenRef.current";
        } else if (hasWon) {
          watchVars.push("won");
          condition = "won && !rewardGivenRef.current";
        } else {
          watchVars.push("gameOver");
          condition = "gameOver && !rewardGivenRef.current";
        }
      }

      const deps = watchVars.join(", ");
      const rewardEffect = `
${indent}// 发放游戏奖励
${indent}useEffect(() => {
${indent}  if (${condition}) {
${indent}    rewardGivenRef.current = true;
${indent}    const isWin = ${
  hasWon && !hasGameOver
    ? "won"
    : hasGameWon
    ? "gameWon"
    : hasWinner
    ? "winner !== 'draw'"
    : hasStatus
    ? 'status === "won"'
    : 'true'
};
${indent}    addGameReward({ coins: isWin ? 10 : 5, exp: isWin ? 10 : 5 }).catch(() => {});
${indent}  }
${indent}}, [${deps}]);`;

      lines.splice(refLineIdx + 1, 0, ...rewardEffect.split("\n").filter(l => l.trim() !== ""));
      content = lines.join("\n");
      modified = true;
    }
  }

  // ── Step 4: Add reward prop to every GameResultOverlay ──────────
  // Use a regex to find each GameResultOverlay tag and add reward
  // Handle both self-closing /> and >...</GameResultOverlay> patterns

  // Pattern: result="win" or result="lose" or result="draw" (literal strings)
  content = content.replace(
    /(<GameResultOverlay[\s\S]*?result="(win|lose|draw)")([\s\S]*?)(\/>|>)/g,
    (match, before, resultVal, middle, closing) => {
      if (match.includes("reward=")) return match;
      const coins = resultVal === "win" ? 10 : 5;
      const exp = resultVal === "win" ? 10 : 5;
      // Insert reward prop right after the result prop
      const insert = `\n        reward={{ coins: ${coins}, exp: ${exp} }}`;
      return before + insert + middle + closing;
    },
  );

  // Pattern: result={expression} (for expressions)
  content = content.replace(
    /(<GameResultOverlay[\s\S]*?result=\{([^}]+)\})([\s\S]*?)(\/>|>)/g,
    (match, before, resultExpr, middle, closing) => {
      if (match.includes("reward=")) return match;
      const expr = resultExpr.trim();
      const rewardExpr = `{ coins: ${expr} === 'draw' ? 5 : ${expr} === 'win' ? 10 : 5, exp: ${expr} === 'draw' ? 5 : ${expr} === 'win' ? 10 : 5 }`;
      const insert = `\n        reward={${rewardExpr}}`;
      return before + insert + middle + closing;
    },
  );

  if (modified) {
    fs.writeFileSync(filePath, content, "utf-8");
    return { success: true };
  }

  return { skipped: true, reason: "no changes needed" };
}

// Also process component files
const extraFiles = [
  path.join(GAMES_DIR, "bubble", "components.js"),
  path.join(GAMES_DIR, "othello", "components.js"),
];

console.log("Adding game rewards...\n");

const gameDirs = fs
  .readdirSync(GAMES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

let ok = 0, skip = 0;

for (const game of gameDirs) {
  const indexPath = path.join(GAMES_DIR, game, "index.js");
  if (!fs.existsSync(indexPath)) continue;

  try {
    const result = processFile(indexPath);
    if (result.success) {
      console.log(`  [OK] ${game}`);
      ok++;
    } else {
      console.log(`  [SKIP] ${game} - ${result.reason}`);
      skip++;
    }
  } catch (e) {
    console.log(`  [ERR] ${game} - ${e.message}`);
  }
}

for (const file of extraFiles) {
  if (!fs.existsSync(file)) continue;
  const name = path.basename(path.dirname(file)) + "/" + path.basename(file);
  try {
    const result = processFile(file);
    if (result.success) {
      console.log(`  [OK] ${name}`);
      ok++;
    } else {
      console.log(`  [SKIP] ${name} - ${result.reason}`);
      skip++;
    }
  } catch (e) {
    console.log(`  [ERR] ${name} - ${e.message}`);
  }
}

console.log(`\nDone! OK: ${ok}, Skipped: ${skip}`);
