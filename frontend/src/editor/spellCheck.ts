import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  hoverTooltip,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

export interface SpellIssue {
  from: number;
  to: number;
  word: string;
  suggestion?: string;
}

const CUSTOM_DICT_KEY = "pyforge.spellcheck.customWords";

const COMMON_TYPOS: Record<string, string> = {
  teh: "the",
  recieve: "receive",
  seperate: "separate",
  occured: "occurred",
  untill: "until",
  wich: "which",
  becuase: "because",
  definately: "definitely",
  enviroment: "environment",
  paramter: "parameter",
  retrun: "return",
  improt: "import",
  calcualte: "calculate",
  calucate: "calculate",
  funtion: "function",
  varible: "variable",
  lenght: "length",
  heigth: "height",
  widht: "width",
  mesage: "message",
  erorr: "error",
  succes: "success",
  sucess: "success",
  documnet: "document",
  proejct: "project",
  pyhton: "python",
  databse: "database",
  resposne: "response",
  requets: "requests",
  exmaple: "example",
  exampel: "example",
  defualt: "default",
  inital: "initial",
  intial: "initial",
  compelte: "complete",
  avalable: "available",
  availble: "available",
  upadte: "update",
  updtae: "update",
  instal: "install",
  insall: "install",
  packge: "package",
  packges: "packages",
  dirctory: "directory",
  directroy: "directory",
  filname: "filename",
  fiel: "file",
  writting: "writing",
  runing: "running",
  stoping: "stopping",
  connet: "connect",
  conection: "connection",
  authnticate: "authenticate",
  authentification: "authentication",
  configuraton: "configuration",
  inteface: "interface",
  implment: "implement",
  implmentation: "implementation",
  dependancy: "dependency",
  dependancies: "dependencies",
  langauge: "language",
  syntx: "syntax",
  waring: "warning",
  warings: "warnings",
};

// Core English + Python/software vocabulary (roots; inflections handled in isKnownWord)
const BASE_WORDS = new Set(
  (
    "a about above accept access account across act action active actual add address admin " +
    "after again against age agent agree ahead all allow almost alone along already also " +
    "always am among amount an and another answer any anyone anything api app appear append " +
    "apple apply archive are area argue arm around arrange array arrive art article as ask " +
    "assert assign assist assume at attach attempt attend auto automatic available avoid " +
    "await away back background bad balance band bar base basic batch be bear beat because " +
    "become been before begin behind being believe below best better between beyond big " +
    "binary bind bit black blank block blog blue board body book bool boolean boot border " +
    "both bottom bound box branch break bridge brief bring broad broken brother brown " +
    "browse browser bucket buffer bug build built bundle burn bus busy but button buy by " +
    "byte cache call calm came camera can cancel candidate cannot cap capable capital " +
    "capture card care carry case cast cat catch category cause cell center central certain " +
    "chain chair chance change channel chapter character charge chart check child children " +
    "choice choose chose chosen chrome chunk circle city claim class clean clear click " +
    "client clip clipboard clone close cloud cluster code cold collect color column combine " +
    "come command comment commit common compare compile complete component compose compute " +
    "computer concern condition config configure confirm connect console constant construct " +
    "contain container content context continue control convert cookie cool copy core " +
    "corner correct cost could count counter country couple course cover crash create " +
    "credit critical cross crowd current cursor custom customize cut cycle daily dark data " +
    "database date day dead deal dear death debug decide decimal declare decode decorate " +
    "decorator deep default defect defer define degree delay delete deliver demo depend " +
    "dependency deploy depth derive describe design desire desk desktop detail detect " +
    "develop developer device dialog dict dictionary did die diff difference different " +
    "direct directory disable discard discover disk dispatch display divide do doc docs " +
    "docstring document does dog doing domain done door double down download draft drag " +
    "draw dream drive driver drop dry due during each early earn earth east easy eat " +
    "edge edit editor effect efficient effort eight either element else email embed emit " +
    "empty enable encode end engine enjoy enough ensure enter entire entry enum env " +
    "environment equal error escape essential establish evaluate even event ever every " +
    "everything exact example exceed except exception exchange exclude execute exist " +
    "existing exit expand expect expense experience experiment expert explain explicit " +
    "explore export expose express extend extension external extra extract eye face fact " +
    "factor fail failure fair fall false family famous fan far fast fatal father fault " +
    "favor feature feed feedback feel feet fell felt few field fight figure file fill " +
    "filter final find fine finger finish fire firm first fit five fix fixed flag flame " +
    "flash flat flip float floor flow flush fly focus fold folder follow font food foot " +
    "for force foreign forest forever forget form format former forward found four frame " +
    "framework free fresh friend from front full fun function fund future gain game gap " +
    "garden gas gate gather gave general generate generic get git github give given glad " +
    "glass global go goal goes going gold gone good got govern grab grade grain grand " +
    "grant graph grasp grass gray great green greet grew grid ground group grow growth " +
    "guard guess guest guide gutter habit had half hall hand handle hang happen happy " +
    "hard harm has hat hate have he head health hear heart heat heavy held hello help " +
    "her here hero high highlight hint his history hit hold hole home hope horse host " +
    "hot hour house how however huge human hundred hung hurry hurt i ice icon id idea " +
    "ideal identify idle if ignore image imagine immediate impact implement import " +
    "important improve in inch include income increase indeed index indicate individual " +
    "industry info inform initial inject inline input insert inside inspect install " +
    "instance instead instruct intend intent interact interface internal internet " +
    "interpreter into introduce invalid invest invite invoke involve is island issue it " +
    "item its itself job join joint joke journal journey joy judge jump just keep kept " +
    "key keyboard keymap keyword kick kid kill kind king kitchen knee knew knife knock " +
    "know known label lack lady laid lake land language large last late later latest " +
    "laugh launch law lay layer lead leaf learn least leave led left leg legal lend " +
    "length less lesson let letter level library license lie life lift light like likely " +
    "limit line link lint linter linux list listen little live load local locate lock " +
    "log logic long look loop loose lose loss lost lot loud love low lower luck lunch " +
    "machine macos made magic mail main maintain major make male man manage manager " +
    "manner many map march mark market marry mask mass master match material matter may " +
    "maybe me mean measure mechanism media meet member memory mention menu merge merit " +
    "message meta metal method middle might mile milk million mind mine minimal minimum " +
    "minor minute mirror miss missing mission mistake mix mock mode model modern modify " +
    "module moment money monitor month mood moon more morning most mother motion mount " +
    "mountain mouse mouth move movie much mud multiple must my myself nail name narrow " +
    "nation native natural nature near nearly neat necessary neck need negative neighbor " +
    "neither nerve nest net network never new news next nice night nine no nobody nod " +
    "noise none nor normal north nose not note nothing notice notify noun now nowhere " +
    "null number numeric object observe obtain obvious occasion occur ocean odd of off " +
    "offer office official often oh oil ok okay old on once one only onto open operate " +
    "opinion opportunity oppose option or orange order ordinary organ organize origin " +
    "other otherwise ought our out outcome outer outline output outside over overall " +
    "override own owner pack package page paid pain paint pair pale pan panel paper " +
    "parent park parse parser part partial particle particular partner party pass passage " +
    "past paste patch path patient pattern pause pay peace peak pen pencil people per " +
    "percent perfect perform perhaps period permit person personal persuade pet phase " +
    "phone photo phrase physical pick picture piece pile pilot pin pine pink pipe pit " +
    "pitch place plain plan plane planet plant plastic plate platform play please " +
    "pleasure plenty plot plug plugin plus pocket poem poet point poison pole police " +
    "policy polish polite pool poor pop popular population port portable portal portion " +
    "position positive possess possible post pot potato potential pour powder power " +
    "practice praise pray predict prefer prepare present preserve press pressure pretty " +
    "prevent previous price pride primary prime prince print prior priority prison " +
    "private prize probable problem proceed process produce product profession profile " +
    "profit program progress project promise promote prompt proof proper property " +
    "propose protect protein protest proud prove provide provider province public pull " +
    "pump punch punish pupil purchase pure purple purpose push put puzzle qualify " +
    "quality quantity quarter queen question quick quiet quit quite quote race radio " +
    "rail rain raise range rank rapid rare rate rather ratio raw reach react read " +
    "reader ready real realize really reason rebuild recall receive recent recognize " +
    "recommend record recover red reduce refer reference reflect reform refuse regard " +
    "region register regular reject relate relation relative relax release relevant " +
    "relief rely remain remark remember remind remote remove render repair repeat " +
    "replace reply report represent request require rescue research reserve resign " +
    "resist resolve resort resource respect respond response rest restore restrict " +
    "result retain retire return reveal review revise reward rhythm ribbon rice rich " +
    "rid ride right ring rise risk river road roar rob rock role roll roof room root " +
    "rope rose rough round route routine row royal rub rubber rude ruin rule run runner " +
    "rush rust sad safe safety said sail sake salad salary sale salt same sample sand " +
    "sang sat satisfy save saw say scale scan scare scene schedule schema scheme school " +
    "science scope score scratch scratchpad screen script scroll sea seal search season " +
    "seat second secret section sector secure see seed seek seem seen select self sell " +
    "send senior sense sent sentence separate sequence series serious serve server " +
    "service session set setting settle seven several severe shade shadow shake shall " +
    "shallow shame shape share sharp she sheep sheet shelf shell shelter shift shine " +
    "ship shirt shock shoe shoot shop shore short shot should shoulder shout show " +
    "shower shut shy sick side sidecar sight sign signal silent silk silver similar " +
    "simple since sing single sink sir sister sit site situation six size skill skin " +
    "skip skirt sky sleep slice slide slight slip slope slow small smart smell smile " +
    "smoke smooth snake snap snow so soap social society sock soft software soil solar " +
    "sold soldier sole solid solution solve some somebody somehow someone something " +
    "sometimes somewhat somewhere son song soon sorry sort soul sound soup source " +
    "south space spare speak special specific speech speed spell spend spent spin " +
    "spirit split spoke spoken spoon sport spot spread spring square stable stack staff " +
    "stage stair stake stamp stand standard star stare start state statement station " +
    "status stay steady steal steam steel steep stem step stick stiff still stir stock " +
    "stomach stone stood stop store storm story straight strange strap straw stream " +
    "street strength stress stretch strict strike string strip stroke strong structure " +
    "struggle stuck student studio study stuff style subject submit subscribe subset " +
    "substance succeed success such sudden suffer sugar suggest suit suite sum summary " +
    "summer sun super supply support suppose sure surface surprise surround survey " +
    "survive suspect suspend sustain swallow swear sweep sweet swell swim swing switch " +
    "sword symbol symptom sync syntax system table tackle tag tail take tale talent " +
    "talk tall tank tap tape target task taste taught tax tea teach team tear tech " +
    "technical technique technology tell temper template temporary ten tend tender " +
    "tennis tense tent term terminal test text than thank that the their them theme " +
    "themselves then theory there therefore these they thick thief thin thing think " +
    "third this those though thought thousand thread threat three threw throat through " +
    "throw thrown thumb thunder thus tick ticket tide tidy tie tight till time tiny " +
    "tip tire title to today toe together told tomorrow tone tongue tonight too took " +
    "tool tooth top topic total touch tough tour toward tower town toy trace track " +
    "trade tradition traffic trail train transfer transform translate transport trap " +
    "trash travel tray treat tree trend trial tribe trick tried trigger trim trip " +
    "troop trouble truck true truly trust truth try tube tune tunnel turn twelve " +
    "twenty twice twin twist two type typo typical ugly ultimate unable uncle under " +
    "understand undo union unique unit unite universe unknown unless unlike unlikely " +
    "until unusual up update upgrade upon upper upset urban urge us use used user " +
    "usual utility valid valley value variable variant variety various vary vast " +
    "vehicle venture verb verify version versus very vessel veteran via victim victory " +
    "video view village violate violent virtual virus visible visit visitor visual " +
    "vital voice void volume volunteer vote vowel wage wait wake walk wall wander " +
    "want war warm warn warning wash waste watch water wave way we weak wealth weapon " +
    "wear weather web website wedding week weekend weigh weight welcome well went were " +
    "west western wet what whatever wheel when whenever where whereas wherever whether " +
    "which while whisper white who whoever whole whom whose why wide width wife wild " +
    "will willing win wind window wine wing winner winter wipe wire wisdom wise wish " +
    "with withdraw within without witness woman women won wonder wood wooden wool " +
    "word work workbench worker world worm worry worse worst worth would wound wrap " +
    "wreck wrist write writer written wrong wrote yard yeah year yellow yes yesterday " +
    "yet yield you young your yours yourself youth zero zone " +
    // Python & software ecosystem terms
    "pyforge fastapi django flask typer pytest ruff basedpyright debugpy uvicorn " +
    "pydantic starlette httpx asyncio uvloop websocket websockets pywinpty pyinstaller " +
    "tauri webkit webkitgtk codemirror xterm vitest react typescript javascript json " +
    "toml yaml html css markdown utf pip venv virtualenv conda poetry uv cli gui ide " +
    "lsp dap pty stdio stdout stderr stdin localhost http https url uri api sdk " +
    "readme gitignore pyproject sqlite ubuntu debian mint macos windows linux"
  ).split(/\s+/),
);

function getCustomWords(): Set<string> {
  try {
    const raw = window.localStorage.getItem(CUSTOM_DICT_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((w) => String(w).toLowerCase())) : new Set();
  } catch {
    return new Set();
  }
}

export function addCustomDictionaryWord(word: string): void {
  const lower = word.trim().toLowerCase();
  if (!lower) return;
  const current = getCustomWords();
  current.add(lower);
  try {
    window.localStorage.setItem(CUSTOM_DICT_KEY, JSON.stringify([...current]));
  } catch {
    // Ignore storage errors
  }
}

export function isKnownWord(rawWord: string, customWords?: Set<string>): boolean {
  const lower = rawWord.toLowerCase();
  if (lower.length <= 2) return true;
  if (lower in COMMON_TYPOS) return false;
  if (BASE_WORDS.has(lower) || customWords?.has(lower)) return true;

  // Regular English inflectional checks
  const candidates: string[] = [];
  if (lower.endsWith("ies") && lower.length > 4) candidates.push(`${lower.slice(0, -3)}y`);
  if (lower.endsWith("ied") && lower.length > 4) candidates.push(`${lower.slice(0, -3)}y`);
  if (lower.endsWith("es") && lower.length > 3) candidates.push(lower.slice(0, -2));
  if (lower.endsWith("s") && lower.length > 3) candidates.push(lower.slice(0, -1));
  if (lower.endsWith("ed") && lower.length > 4) {
    const stem = lower.slice(0, -2);
    candidates.push(stem, lower.slice(0, -1));
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.push(stem.slice(0, -1));
    }
  }
  if (lower.endsWith("ing") && lower.length > 5) {
    const stem = lower.slice(0, -3);
    candidates.push(stem, `${stem}e`);
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.push(stem.slice(0, -1));
    }
  }
  if (lower.endsWith("ly") && lower.length > 4) candidates.push(lower.slice(0, -2));
  if (lower.endsWith("er") && lower.length > 4) {
    candidates.push(lower.slice(0, -2), lower.slice(0, -1));
  }
  if (lower.endsWith("est") && lower.length > 5) {
    candidates.push(lower.slice(0, -3), lower.slice(0, -2));
  }
  return candidates.some((c) => BASE_WORDS.has(c) || Boolean(customWords?.has(c)));
}

function scanProseSlice(
  slice: string,
  baseOffset: number,
  customWords: Set<string>,
  issues: SpellIssue[],
): void {
  const wordRe = /\b[A-Za-z]{3,28}\b/g;
  let match: RegExpExecArray | null;
  while ((match = wordRe.exec(slice)) !== null) {
    const word = match[0];
    const idx = match.index;
    const prev = idx > 0 ? slice[idx - 1] : "";
    const next = idx + word.length < slice.length ? slice[idx + word.length] : "";
    // Skip snake_case, paths, URLs, flags, camelCase internals
    if (prev === "_" || prev === "/" || prev === "." || prev === "-" || next === "_") continue;
    if (/^[A-Z0-9]+$/.test(word)) continue; // Skip ALL-CAPS acronyms
    if (/[a-z][A-Z]/.test(word)) continue; // Skip camelCase identifiers

    if (!isKnownWord(word, customWords)) {
      issues.push({
        from: baseOffset + idx,
        to: baseOffset + idx + word.length,
        word,
        suggestion: COMMON_TYPOS[word.toLowerCase()],
      });
    }
  }
}

export function findMarkdownSpellingIssues(
  text: string,
  customWords: Set<string> = new Set(),
): SpellIssue[] {
  const issues: SpellIssue[] = [];
  // Mask fenced code blocks, inline code, and URLs with spaces to keep offsets exact
  const masked = text
    .replace(/```[\s\S]*?```/g, (m) => " ".repeat(m.length))
    .replace(/`[^`\n]+`/g, (m) => " ".repeat(m.length))
    .replace(/https?:\/\/\S+/g, (m) => " ".repeat(m.length));
  scanProseSlice(masked, 0, customWords, issues);
  return issues;
}

function isSpellableFile(filePath: string): "python" | "markdown" | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".pyi")) return "python";
  if (lower.endsWith(".md") || lower.endsWith(".mdx") || lower.endsWith(".txt")) return "markdown";
  return null;
}

function buildSpellDecorations(view: EditorView, filePath: string): DecorationSet {
  const mode = isSpellableFile(filePath);
  if (!mode) return Decoration.none;

  const customWords = getCustomWords();
  const issues: SpellIssue[] = [];

  if (mode === "markdown") {
    issues.push(...findMarkdownSpellingIssues(view.state.doc.toString(), customWords));
  } else {
    const docText = view.state.doc.toString();
    syntaxTree(view.state).iterate({
      enter: (node) => {
        if (node.name === "Comment" || node.name === "String") {
          const slice = docText.slice(node.from, node.to);
          // For strings, focus on multi-word prose / docstrings (skip short keys/paths)
          if (node.name === "String" && !slice.includes(" ")) return;
          const cleaned = slice.replace(/https?:\/\/\S+/g, (m) => " ".repeat(m.length));
          scanProseSlice(cleaned, node.from, customWords, issues);
        }
      },
    });
  }

  const builder = new RangeSetBuilder<Decoration>();
  for (const issue of issues) {
    builder.add(
      issue.from,
      issue.to,
      Decoration.mark({
        class: "cm-forge-spell",
        attributes: {
          "data-spell-word": issue.word,
          ...(issue.suggestion ? { "data-spell-suggestion": issue.suggestion } : {}),
        },
      }),
    );
  }
  return builder.finish();
}

export function createSpellCheckExtension(filePath: string) {
  const mode = isSpellableFile(filePath);
  if (!mode) return [];

  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildSpellDecorations(view, filePath);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildSpellDecorations(update.view, filePath);
        }
      }
    },
    { decorations: (v) => v.decorations },
  );

  const tooltip = hoverTooltip((view, pos) => {
    const decoSet = view.plugin(plugin)?.decorations;
    if (!decoSet) return null;
    let found: { from: number; to: number; word: string; suggestion?: string } | null = null;
    decoSet.between(pos, pos, (from, to, value) => {
      const attrs = value.spec.attributes as Record<string, string> | undefined;
      if (attrs?.["data-spell-word"]) {
        found = {
          from,
          to,
          word: attrs["data-spell-word"],
          suggestion: attrs["data-spell-suggestion"],
        };
      }
    });
    if (!found) return null;
    const target = found as { from: number; to: number; word: string; suggestion?: string };

    return {
      pos: target.from,
      end: target.to,
      above: true,
      create() {
        const dom = document.createElement("div");
        dom.className = "cm-forge-hover-tooltip";
        dom.style.padding = "6px 8px";
        dom.style.fontSize = "11px";
        dom.style.display = "flex";
        dom.style.alignItems = "center";
        dom.style.gap = "8px";

        const label = document.createElement("span");
        label.textContent = target.suggestion
          ? `Spelling: "${target.word}" → "${target.suggestion}"?`
          : `Spelling: "${target.word}"`;
        dom.appendChild(label);

        if (target.suggestion) {
          const fixBtn = document.createElement("button");
          fixBtn.type = "button";
          fixBtn.textContent = `Use "${target.suggestion}"`;
          fixBtn.style.padding = "2px 6px";
          fixBtn.style.borderRadius = "4px";
          fixBtn.style.background = "rgba(245, 158, 11, 0.2)";
          fixBtn.style.color = "#FCD34D";
          fixBtn.style.cursor = "pointer";
          fixBtn.onclick = () => {
            view.dispatch({
              changes: { from: target.from, to: target.to, insert: target.suggestion! },
            });
          };
          dom.appendChild(fixBtn);
        }

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.textContent = "Ignore";
        addBtn.style.padding = "2px 6px";
        addBtn.style.borderRadius = "4px";
        addBtn.style.background = "#1C202C";
        addBtn.style.color = "#9AA5BE";
        addBtn.style.cursor = "pointer";
        addBtn.onclick = () => {
          addCustomDictionaryWord(target.word);
          view.dispatch({ effects: [] });
        };
        dom.appendChild(addBtn);

        return { dom };
      },
    };
  });

  return [plugin, tooltip];
}
