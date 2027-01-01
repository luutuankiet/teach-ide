// The exercise half: lists, opening, checking, chatting about an exercise, roadmaps and setup.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { RegisterExercises } from './chat-api';
import { activeFile, checkButton } from './check-button';
import { setting, signedIn } from './claude';
import { exerciseOf, inside } from './exercise-file';
import { exerciseHome, sharedFolder } from './exercise-home';
import { closeWelcome, ExerciseWindow } from './exercise-window';
import { FilesView } from './files-view';
import { appendAttempt, readExercise, roadmapFolder, taskFile, transcripts, type Exercise } from './exercises';
import { grade, type GradeResult } from './grade';
import { registerHelp } from './help';
import { registerHome } from './home/panel';
import { mark } from './marks';
import { NewFolders } from './new-folders';
import { ResultPage } from './result';
import { resultTitle } from './result-page';
import { exerciseOfLink } from './exercise-link';
import { Setup } from './setup';
import { ShowPanel } from './show-panel';
import { ExerciseTree, RoadmapTree } from './tree';
import { requireTrust } from './trust';

const REFRESH_DELAY = 400;
const exists = (file: string) => fs.stat(file).then(() => true, () => false);

export const registerExercises: RegisterExercises = async (context, chats) => {
  const tree: ExerciseTree = new ExerciseTree(() => own.cameFrom);
  const own = new ExerciseWindow(context, chats, () => tree.exercises.some((e) => tree.isChecking(e.dir)));
  const roadmaps = new RoadmapTree();
  const setup = new Setup(context, chats, () => tree.exercises.length);
  const log = vscode.window.createOutputChannel('teach-ide');
  const page = new ResultPage(vscode.Uri.joinPath(context.extensionUri, 'dist'), (text) => log.appendLine(text));
  const view = vscode.window.createTreeView('teachIde.exercises', { treeDataProvider: tree });
  const files = new FilesView(tree);
  const panel: ShowPanel = new ShowPanel(tree, view, () => view.visible || files.visible);
  context.subscriptions.push(log, page, view, files, panel, checkButton(tree), vscode.window.registerTreeDataProvider('teachIde.roadmaps', roadmaps));

  context.subscriptions.push(registerHelp(context, () => tree.exercises.length > 0));

  const home = registerHome(context, {
    find: async (dir) => tree.exercises.find((e) => e.dir === dir) ?? await readExercise(dir),
    reveal: async (exercise) => {
      const listed = tree.exercises.find((e) => e.dir === exercise.dir);
      if (listed) return view.reveal(listed, { select: true, focus: true });
      void vscode.window.showInformationMessage(`${exercise.name} is not in the list of this window: it belongs to another project.`);
    },
    log: (text) => log.appendLine(text),
  });
  context.subscriptions.push(home);

  const refresh = async (fresh = false) => {
    await tree.refresh(fresh);
    home.changed(); // also for a known exercise: in a folder made while the editor runs, the watcher of the home sees nothing
    await mark('hasExercises', tree.exercises.length > 0);
  };

  const open = async (exercise: Exercise) => { if (await own.open(exercise) !== 'here') return; await openFile(exercise); await panel.show(exercise); };

  async function openFile(exercise: Exercise): Promise<void> {
    const entry = (await readExercise(exercise.dir))?.entry;
    if (!entry || entry === 'README.md') return openReadme(exercise);
    await vscode.window.showTextDocument(vscode.Uri.file(path.join(exercise.dir, entry)), { viewColumn: vscode.ViewColumn.One, preview: false });
  }

  async function openReadme({ dir, name }: Exercise): Promise<void> {
    const task = await taskFile(dir);
    if (!task) return void vscode.window.showInformationMessage(`${name} has no file to open.`);
    const uri = vscode.Uri.file(task.file);
    // Without a README the task is the comment at the top of this file, so go there even when it is open further down.
    if (!task.isReadme) return void await vscode.window.showTextDocument(uri, { viewColumn: vscode.ViewColumn.One, preview: false, selection: new vscode.Range(0, 0, 0, 0) });
    await vscode.commands.executeCommand('vscode.openWith', uri, 'vscode.markdown.preview.editor', { viewColumn: vscode.ViewColumn.One, preview: false });
  }

  async function check(exercise: Exercise): Promise<void> {
    const { dir, name } = exercise;
    if (tree.isChecking(dir) || !await requireTrust() || tree.isChecking(dir)) return;
    const cancelled = new AbortController();
    context.subscriptions.push({ dispose: () => cancelled.abort() });
    tree.setChecking(dir, true);
    let result: GradeResult;
    try {
      for (const doc of vscode.workspace.textDocuments) if (doc.isDirty && inside(doc.uri.fsPath, dir)) await doc.save();
      const claude = await chats.claude();
      if ('problem' in claude) return void showProblem(`Not checked. ${claude.problem}`);
      const defaultPrompt = await fs.readFile(context.asAbsolutePath('dist/plugin/skills/teach-ide/grader-prompt.md'), 'utf8');
      log.appendLine(`\n${new Date().toLocaleTimeString()} checking ${dir}`);
      result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Checking ${name}`, cancellable: true }, (progress, token) => {
        token.onCancellationRequested(() => cancelled.abort());
        const onProgress = (message: string) => { progress.report({ message }); log.appendLine(message); };
        return grade({ claude: claude.path, dir, model: setting('graderModel'), defaultPrompt, onProgress, signal: cancelled.signal });
      });
      if (result.verdict === null) {
        if (result.reason === 'cancelled') return;
        log.appendLine(result.detail);
        if (result.reason === 'not-started') return void showProblem(`Not checked. Claude Code did not start: ${result.detail}`);
        if (!await signedIn(claude.path)) return void showProblem('Not checked. Claude Code is not signed in. Run claude in a terminal, sign in, then press Check again.');
        return void showProblem('Not checked. Claude ended without a result this extension can read. Your work was not graded; press Check again.');
      }
      log.appendLine(`${result.verdict}: ${result.message}`);
      await appendAttempt(dir, { event: 'graded', verdict: result.verdict, message: result.message, session_id: result.sessionId });
    } catch (error) {
      return void showProblem(`Something went wrong while checking ${name}: ${(error as Error).message}`);
    } finally {
      await refresh().finally(() => tree.setChecking(dir, false)); // read first, so the button never shows the old result
    }
    void showVerdict(exercise, result.verdict === 'pass', result.message);
  }

  async function showProblem(message: string): Promise<void> {
    const answer = await vscode.window.showErrorMessage(message, 'Check my setup', 'Show details');
    if (answer === 'Check my setup') await setup.check();
    if (answer === 'Show details') log.show();
  }

  async function showVerdict(exercise: Exercise, passed: boolean, message: string): Promise<void> {
    const { dir, name } = exercise;
    const chat = 'Chat about it';
    if (setting('resultDisplay') !== 'notification') {
      const tries = (await readExercise(dir))?.tries ?? exercise.tries + 1;
      const shown = await page.show({ passed, exercise: name, message, tries, actions: [chat] }, () => void chatAbout(exercise)).catch(() => false);
      if (shown) return;
    }
    const show = passed ? vscode.window.showInformationMessage : vscode.window.showWarningMessage;
    const answer = await show(`${resultTitle(passed)}: ${name}. ${message}`, chat);
    if (answer) await chatAbout(exercise);
  }

  /** Continues the last check's own conversation when there is one, else starts a chat about the exercise. */
  async function chatAbout(picked: Exercise): Promise<void> {
    if (!await requireTrust()) return;
    const exercise = await readExercise(picked.dir) ?? picked;
    const { dir, name, lastSession, state } = exercise;
    const running = chats.list().find((c) => c.exercise === dir && c.state === 'running' && (!lastSession || c.kind !== 'grading' || c.id === lastSession));
    if (running && (!lastSession || running.id === lastSession)) return chats.focus(running.id);
    const canResume = !!lastSession && (await transcripts(lastSession)).length > 0;
    const teach = context.asAbsolutePath('dist/plugin/skills/teach-ide/scripts/teach');
    const note = canResume
      ? `The learner opened this chat to talk about the check you just did. That check is over, and its instructions no longer apply. This includes the one to answer with a JSON line: nothing reads your replies here, so a verdict written in a reply is lost. Talk normally. A new verdict is saved only by running this command with the Bash tool, with pass or retry: "${teach}" verdict pass --exercise "${dir}" --message "<your message>". When the talk or new code changes your verdict, or the learner asks you to record one, run it once, before you reply.`
      : state === 'new' ? 'The learner has not had a check yet. Give hints, never the solution.' : undefined;
    await chats.start({ kind: canResume ? 'grading' : 'exercise', cwd: dir, exercise: dir, title: name, note, resumeSession: canResume ? lastSession : undefined });
  }

  async function firstExercise(): Promise<void> {
    if (!await requireTrust()) return;
    const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? await sharedFolder();
    if (!cwd) return;
    const topic = await vscode.window.showInputBox({ title: 'Make a first exercise', prompt: 'What do you want to learn?', placeHolder: 'For example: how Python generators save memory' });
    if (topic?.trim()) await chats.start({ kind: 'general', cwd, title: 'First exercise', prompt: `Use the teach-ide skill to build one small exercise about: ${topic.trim()}` });
  }

  // From the list a command gets the exercise, from a title bar the file; from the command palette it asks for one.
  const onExercise = (id: string, title: string, action: (exercise: Exercise) => Promise<void>) => vscode.commands.registerCommand(id, async (given?: Exercise | vscode.Uri) => {
    const known = given instanceof vscode.Uri ? exerciseOf(given.fsPath, tree.exercises) : given?.dir ? given : undefined;
    if (known) return action(known);
    await refresh();
    const picked = await vscode.window.showQuickPick(tree.exercises.map((exercise) => ({ label: exercise.name, description: exercise.topic, exercise })), { title });
    if (picked) await action(picked.exercise);
  });
  context.subscriptions.push(
    onExercise('teachIde.open', 'Open exercise', open),
    vscode.commands.registerCommand('teachIde.openLinked', async (dir: unknown) => {
      if (typeof dir !== 'string') return;
      const folders = (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
      const exercise = await exerciseOfLink(dir, folders, tree.exercises);
      if (exercise) return open(exercise);
      void vscode.window.showWarningMessage(`teach-ide: ${dir} is not one of your exercises. It may have been moved or deleted.`);
    }),
    vscode.commands.registerCommand('teachIde.back', () => own.back()),
    onExercise('teachIde.openReadme', 'Open README', openReadme),
    onExercise('teachIde.showOnMap', 'Show on Map', async ({ dir }) => home.show('showOnMap', dir)),
    onExercise('teachIde.pick', 'Pick for a focus session', async ({ dir }) => home.show('pick', dir)),
    onExercise('teachIde.markDone', 'Mark done', ({ dir }) => home.markDone(dir)),
    onExercise('teachIde.check', 'Check solution', check),
    ...['teachIde.checkFile', 'teachIde.checkFileAgain'].map((id) => vscode.commands.registerCommand(id, (given?: vscode.Uri) => {
      const file = given instanceof vscode.Uri ? given.fsPath : activeFile();
      const exercise = file && exerciseOf(file, tree.exercises);
      if (exercise) return check(exercise);
    })),
    vscode.commands.registerCommand('teachIde.checkFileRunning', () => {}),
    onExercise('teachIde.chatAbout', 'Chat about this exercise', chatAbout),
    vscode.commands.registerCommand('teachIde.refresh', async () => { roadmaps.refresh(); await refresh(true); }),
    vscode.commands.registerCommand('teachIde.firstExercise', firstExercise),
    vscode.commands.registerCommand('teachIde.setup', setup.openWalkthrough),
    vscode.commands.registerCommand('teachIde.checkSetup', setup.check),
    vscode.commands.registerCommand('teachIde.installPlugin', setup.installPlugin),
    vscode.workspace.onDidChangeWorkspaceFolders(() => void refresh(true)),
    chats.onDidEnd(async ({ chat, transcriptDeleted }) => {
      if (!transcriptDeleted || !chat.exercise || !await exists(chat.exercise)) return;
      await appendAttempt(chat.exercise, { event: 'chat-deleted', session_id: chat.id });
      await refresh();
    }),
  );

  // A new or removed exercise needs a new search of the folders; a change inside a known one does not.
  let timer: NodeJS.Timeout | undefined;
  let searchAgain = false;
  const onFile = (uri: vscode.Uri) => {
    searchAgain ||= !tree.exercises.some((e) => inside(uri.fsPath, e.dir));
    clearTimeout(timer);
    timer = setTimeout(() => { const fresh = searchAgain; searchAgain = false; void refresh(fresh); }, REFRESH_DELAY);
  };
  const sets = vscode.workspace.createFileSystemWatcher('**/teaching-exercises/**');
  const maps = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(roadmapFolder()), '*.json'));
  const folders = new NewFolders((file) => onFile(vscode.Uri.file(file)));
  context.subscriptions.push(folders, sets.onDidCreate((uri) => folders.follow(uri.fsPath)), sets.onDidDelete((uri) => folders.follow(uri.fsPath)));
  for (const watcher of [sets, maps]) {
    const react = watcher === sets ? onFile : () => roadmaps.refresh();
    context.subscriptions.push(watcher, watcher.onDidCreate(react), watcher.onDidChange(react), watcher.onDidDelete(react));
  }
  context.subscriptions.push(exerciseHome(onFile, () => void refresh(true)), { dispose: () => clearTimeout(timer) });

  const arrived = await own.arrive();
  const listed = refresh().catch((error) => log.appendLine(String(error)));
  if (arrived) {
    context.subscriptions.push(closeWelcome());
    panel.arrived(vscode.workspace.workspaceFolders![0].uri.fsPath);
    const exercise = await readExercise(vscode.workspace.workspaceFolders![0].uri.fsPath);
    if (exercise) {
      await openFile(exercise);
      await listed;
      await panel.show(exercise); // never the view's focus command: a list still being drawn takes the keyboard back later
    }
  }
  await setup.firstRun();
};
