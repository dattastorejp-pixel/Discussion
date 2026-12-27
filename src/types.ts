export interface DocSummary {
  path: string;
  title: string;
  folder: string;
  excerpt: string;
  updatedAt: string;
  sizeBytes: number;
}

export interface DocDetail {
  path: string;
  title: string;
  folder: string;
  content: string;
  updatedAt: string;
  sizeBytes: number;
}

export interface HeadingItem {
  id: string;
  text: string;
  level: 2 | 3;
}
