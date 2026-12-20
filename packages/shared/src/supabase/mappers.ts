import { CaptureItem, CaptureRow, CaptureCategory } from '../types/capture';
import { sanitizeUrl } from '../utils/url-validator';
import { normalizeSpaceFeatures } from '../utils/space-features';

function sanitizeLinks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((link): link is string => typeof link === 'string')
    .map((link) => sanitizeUrl(link))
    .filter((link): link is string => link !== null);
}

function sanitizePlaces(value: CaptureRow['places']): CaptureRow['places'] {
  if (!Array.isArray(value)) return [];
  return value.map((place) => {
    const links = sanitizeLinks(place.links);
    const { links: _unsafeLinks, ...rest } = place;
    return links.length > 0 ? { ...rest, links } : rest;
  });
}

export function mapRowToCapture(row: CaptureRow): CaptureItem {
  return {
    id: row.id,
    category: row.category as CaptureCategory,
    title: row.title,
    summary: row.summary,
    places: sanitizePlaces(row.places),
    extractedText: row.extracted_text,
    links: sanitizeLinks(row.links),
    tags: row.tags ?? [],
    source: row.source,
    imageUrl: row.image_url,
    createdAt: row.created_at,
    userId: row.user_id,
    confidence: row.confidence,
    reclassifiedAt: row.reclassified_at,
    deletedAt: row.deleted_at,
    sourceAccountId: row.source_account_id,
    spaceFeatures: normalizeSpaceFeatures(row.space_features),
  };
}

export function mapCaptureToRow(item: Partial<CaptureItem>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (item.category !== undefined) row.category = item.category;
  if (item.title !== undefined) row.title = item.title;
  if (item.summary !== undefined) row.summary = item.summary;
  if (item.places !== undefined) row.places = sanitizePlaces(item.places);
  if (item.extractedText !== undefined) row.extracted_text = item.extractedText;
  if (item.links !== undefined) row.links = sanitizeLinks(item.links);
  if (item.tags !== undefined) row.tags = item.tags;
  if (item.source !== undefined) row.source = item.source;
  if (item.imageUrl !== undefined) row.image_url = item.imageUrl;
  if (item.userId !== undefined) row.user_id = item.userId;
  if (item.confidence !== undefined) row.confidence = item.confidence;
  if (item.reclassifiedAt !== undefined) row.reclassified_at = item.reclassifiedAt;
  if (item.deletedAt !== undefined) row.deleted_at = item.deletedAt;
  if (item.sourceAccountId !== undefined) row.source_account_id = item.sourceAccountId;
  if (item.spaceFeatures !== undefined) row.space_features = normalizeSpaceFeatures(item.spaceFeatures);
  return row;
}
