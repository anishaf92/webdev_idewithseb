import type { FileMap, TreeNode } from '../types';

export function normalizePath(raw: string): string {
  return raw
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')
    .replace(/\/$/, '')
    .trim();
}

export function isValidRelativePath(raw: string): boolean {
  const clean = normalizePath(raw);
  if (!clean || clean.length > 200) return false;
  const segments = clean.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return false;
    if (/[<>:"|?*\x00-\x1f]/.test(seg)) return false;
  }
  return true;
}

export function buildFileTree(files: FileMap, emptyFolders: string[]): TreeNode[] {
  const rootMap = new Map<string, TreeNode>();

  const ensureFolder = (folderPath: string): TreeNode => {
    const existing = rootMap.get(`folder:${folderPath}`);
    if (existing) return existing;

    const parts = folderPath.split('/');
    const name = parts[parts.length - 1];
    const node: TreeNode = {
      name,
      path: folderPath,
      type: 'folder',
      children: [],
    };
    rootMap.set(`folder:${folderPath}`, node);

    if (parts.length > 1) {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      parent.children!.push(node);
    }
    return node;
  };

  for (const folder of emptyFolders) {
    const clean = normalizePath(folder);
    if (clean) ensureFolder(clean);
  }

  const topLevelNodes: TreeNode[] = [];

  for (const filePath of Object.keys(files)) {
    const clean = normalizePath(filePath);
    if (!clean) continue;
    const parts = clean.split('/');
    const name = parts[parts.length - 1];
    const fileNode: TreeNode = {
      name,
      path: clean,
      type: 'file',
    };

    if (parts.length === 1) {
      topLevelNodes.push(fileNode);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      parent.children!.push(fileNode);
    }
  }

  for (const [key, node] of rootMap.entries()) {
    if (key.startsWith('folder:') && !node.path.includes('/')) {
      topLevelNodes.push(node);
    }
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    for (const node of nodes) {
      if (node.children) sortNodes(node.children);
    }
    return nodes;
  };

  return sortNodes(topLevelNodes);
}
