import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { PickedFile } from '../types';

export type FileKind = 'PDF' | 'PowerPoint' | 'Word' | 'Image';

/** "PDF" / "PowerPoint" / "Word" / "Image", from the MIME type or the file extension (else the extension). */
export function fileTypeLabel(file: PickedFile): FileKind | string {
  const mime = file.mimeType ?? '';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'PDF';
  }
  if (mime.includes('presentation') || ext === 'pptx') {
    return 'PowerPoint';
  }
  if (mime.includes('wordprocessing') || ext === 'docx') {
    return 'Word';
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg'].includes(ext)) {
    return 'Image';
  }
  return ext ? ext.toUpperCase() : 'File';
}

type FileIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** A file-type icon (MaterialCommunityIcons) for the picked file. */
export function fileTypeIcon(file: PickedFile): FileIconName {
  switch (fileTypeLabel(file)) {
    case 'PDF':
      return 'file-pdf-box';
    case 'PowerPoint':
      return 'file-powerpoint-box';
    case 'Word':
      return 'file-word-box';
    case 'Image':
      return 'file-image';
    default:
      return 'file-document-outline';
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
