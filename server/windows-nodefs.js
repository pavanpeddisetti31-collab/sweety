import { NodeFS } from '@electric-sql/pglite/nodefs';

// Windows directory attributes (especially OneDrive's read-only marker) are not
// POSIX access permissions. Emscripten otherwise treats stat's missing write /
// execute bits as a denial even when the Windows ACL permits file creation.
// Normalize directory bits inside the WASM mount only. Real host file operations
// still pass through Node and remain subject to the Windows ACL.
export class WindowsNodeFS extends NodeFS {
  async init(pg, opts) {
    const result = await super.init(pg, opts);
    result.emscriptenOpts.preRun = [
      (module) => {
        const getMode = module.NODEFS.getMode.bind(module.NODEFS);
        module.NODEFS.getMode = (path) => {
          const mode = getMode(path);
          return module.FS.isDir(mode) ? mode | 0o700 : mode;
        };
      },
      ...(result.emscriptenOpts.preRun || []),
    ];
    return result;
  }
}
