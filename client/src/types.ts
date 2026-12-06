export type FileMap = Record<string, string>;

export type ViewportMode = 'desktop' | 'tablet' | 'mobile';

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'table';

export interface ConsoleArg {
  kind: string;
  text: string;
}

export interface ConsoleEntry {
  id: string;
  level: ConsoleLevel;
  args: ConsoleArg[];
  timestamp: number;
}

export interface NetworkEntry {
  id: string | number;
  kind: 'fetch' | 'xhr';
  method: string;
  url: string;
  phase: 'start' | 'end' | 'error';
  status?: number;
  ok?: boolean;
  error?: string;
  durationMs?: number;
  timestamp: number;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'folder' | 'file';
  children?: TreeNode[];
}
