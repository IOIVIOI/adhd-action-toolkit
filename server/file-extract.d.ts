export interface ExtractedFile {
  file_id: string;
  name: string;
  mime: string;
  pages: number;
  text: string;
  excerpt: string;
  truncated: boolean;
}

export function extractFileText(input: {
  name: string;
  mime: string;
  dataBase64: string;
}): Promise<ExtractedFile>;
