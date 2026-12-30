// Opens the home once and prints its answer, for tests that need a second program.
// Arguments: the module with openHome, the worker, the database folder, the starter file, open folders.
const [home, workerFile, folder, starterFile, ...projects] = process.argv.slice(2);
const loaded = await import(home);
const store = await (loaded.openHome ?? loaded.default.openHome)({ folder, workerFile, starterFile, projects: () => projects });
const data = await store.refresh();
process.stdout.write(JSON.stringify({ data, status: store.status }));
await store.close();
