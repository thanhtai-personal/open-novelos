import { basename, basenameWithoutExtension } from '@novelos/root/shared/story-markdown/markdown-utils.mjs';
import { parseMarkdownFields, parseSourceSemantics } from '@novelos/root/shared/story-markdown/story-markdown-structure.mjs';

const REFERENCE_NODE_PATTERN =
  /collection|registry|projection|routing|index|system|historical-lineage/iu;

const REFERENCE_FILE_PATTERN =
  /(?:^|_)(?:readme|chi_muc|danh_sach|bach_khoa|ban_do|canon_khoa|he_thong|tong_quan|quan_he|nhan_qua|doi_chieu|can_review|cong_phap|registry|index)(?:_|$)/iu;

export function classifyStoryPath(sourceRef, content = '') {
  const normalized = sourceRef.toLowerCase();
  if (isChapterReviewReadme(normalized)) return null;
  const title = headingTitle(content, basenameWithoutExtension(sourceRef));
  const semantics = parseSourceSemantics(content, title);
  const status = semantics.lifecycleStatus;

  if (normalized.startsWith('characters/')) {
    if (isCharacterTemplate(sourceRef, content)) return null;
    const nodeType = characterNodeType(content);
    if (nodeType === 'character') {
      return entity('CHARACTER', status, semantics);
    }
    if (nodeType && REFERENCE_NODE_PATTERN.test(nodeType)) {
      return reference(status, semantics);
    }
    if (isCharacterReference(sourceRef, content)) {
      return reference(status, semantics);
    }
    return entity(inferEntityType(title, content), status, semantics);
  }

  if (normalized.startsWith('worlds/')) {
    return entity(inferWorldType(title, content), status, semantics);
  }

  if (normalized.startsWith('timelines/')) return document('TIMELINE', status, semantics);
  if (normalized.startsWith('outlines/')) return document('ARC_OUTLINE', status, semantics);

  if (normalized.startsWith('manuscript/ready/')) {
    return document('CHAPTER', 'APPROVED', semantics);
  }
  if (normalized.startsWith('manuscript/drafts/')) {
    return document('CHAPTER', 'DRAFT', semantics);
  }
  if (normalized.startsWith('manuscript/raw/')) {
    return document('CHAPTER', 'RAW', semantics);
  }

  if (normalized.startsWith('canon/')) {
    if (isTimeline(sourceRef, title)) {
      return document('TIMELINE', status, semantics);
    }
    if (normalized.includes('canon/05-dan-y/')) {
      return document('ARC_OUTLINE', status, semantics);
    }
    if (normalized.includes('canon/06-danh-sach-chuong/')) {
      return document('CHAPTER_OUTLINE', status, semantics);
    }
    if (normalized.includes('canon/07-phuc-but/')) {
      return document('THREAD', status, semantics);
    }
    return document(
      'CANON',
      status,
      isCanonReference(sourceRef)
        ? { ...semantics, authority: 'REFERENCE' }
        : semantics,
    );
  }

  if (normalized.startsWith('writing-profile/')) {
    return document(
      'STYLE_GUIDE',
      status,
      normalized.includes('writing-profile/examples/')
        ? { ...semantics, authority: 'REFERENCE' }
        : semantics,
    );
  }

  if (normalized.startsWith('publishing/')) {
    return document('PUBLISHING_TRACKER', status, semantics);
  }

  return null;
}

function isChapterReviewReadme(normalizedPath) {
  return /^manuscript\/(?:raw|drafts|ready)\/(?:.*\/)?readme\.md$/u.test(normalizedPath)
    || /^canon\/06-danh-sach-chuong\/(?:.*\/)?readme\.md$/u.test(normalizedPath);
}

export function characterNodeType(content) {
  const fields = parseMarkdownFields(content);
  return String(fields['Loại node'] || '').trim().toLowerCase();
}

export function inferEntityType(title, content) {
  const normalizedTitle = normalizeText(title);
  const lead = normalizeText(content.slice(0, 3500));

  if (looksLikeFaction(normalizedTitle, lead)) return 'FACTION';
  if (looksLikeArtifact(normalizedTitle, lead)) return 'ARTIFACT';
  if (looksLikeLocation(normalizedTitle, lead)) return 'LOCATION';
  return 'CHARACTER';
}

function entity(type, status, semantics) {
  return {
    kind: 'ENTITY',
    type,
    status: status === 'DRAFT' ? 'DRAFT' : status,
    authority: semantics.authority,
  };
}

function document(type, status, semantics) {
  return {
    kind: 'DOCUMENT',
    type,
    status,
    authority: semantics.authority,
  };
}

function reference(status, semantics) {
  return document(
    'CHARACTER_REFERENCE',
    status === 'DRAFT' ? 'DRAFT' : status,
    { ...semantics, authority: 'REFERENCE' },
  );
}

function isCharacterTemplate(sourceRef, content) {
  return (
    /(?:^|[/_])template(?:_|\.|$)/iu.test(sourceRef) ||
    characterNodeType(content) === 'character-template'
  );
}

function isCharacterReference(sourceRef, content) {
  const nodeType = characterNodeType(content);
  if (nodeType === 'character') return false;
  if (nodeType && REFERENCE_NODE_PATTERN.test(nodeType)) return true;

  const basename = basenameWithoutExtension(sourceRef).replace(/-/gu, '_');
  if (REFERENCE_FILE_PATTERN.test(basename)) return true;

  const title = content.match(/^#\s+(.+)$/mu)?.[1]?.trim() || '';
  if (title.includes(',') && /^##\s+Nhóm\b/mu.test(content)) return true;
  if (/hồ sơ chi tiết xem\s*:/iu.test(content)) return true;
  if (
    /\s(?:và|va)\s/iu.test(title) &&
    !/^##\s+Định vị\b/mu.test(content)
  ) {
    return true;
  }

  const ownership = normalizeText(
    parseMarkdownFields(content)['Quyền sở hữu semantic'] || '',
  );
  return (
    /registry|file nhom|owner tung member|du lieu ca nhan thuoc owner|lich su chung/u.test(
      ownership,
    ) &&
    !/owner duy nhat|owner identity|owner current/u.test(ownership)
  );
}

function isCanonReference(sourceRef) {
  const basename = basenameWithoutExtension(sourceRef);
  return /^README(?:_|$)/iu.test(basename) || /^INDEX_TRA_CUU_SOURCE$/iu.test(basename);
}

function isTimeline(sourceRef, title) {
  const basename = basenameWithoutExtension(sourceRef);
  return /(?:^|_)timeline(?:_|$)/iu.test(basename) || /\btimeline\b/iu.test(title);
}

function inferWorldType(title, content) {
  const normalized = normalizeText(`${title} ${content.slice(0, 1200)}`);
  return /dia diem|dia vuc|thanh|cung|quan|son|vuc/u.test(normalized)
    ? 'LOCATION'
    : 'WORLD';
}

function looksLikeFaction(title) {
  return /^(phe|the luc|tong mon|giao phai)\b/u.test(title);
}

function looksLikeArtifact(title, lead) {
  if (hasCharacterProfileMarkers(lead)) return false;
  const titleLooksLikeArtifact =
    /\b(kiem|thuong|dinh|lo|dang|kinh|an|thap|bia|chau|chuong|co|phien|quat|nhan|thu|qua|giap)\b/u.test(
      title,
    );
  if (!titleLooksLikeArtifact) return false;
  const artifactLead =
    /\b(phap bao|bi bao|thien dao khi|linh can|linh vat|than khi|bao vat|khi quan cua thien quy)\b/u.test(
      lead,
    );
  return artifactLead;
}

function looksLikeLocation(title, lead) {
  if (hasCharacterProfileMarkers(lead)) return false;
  const locationTitle =
    /\b(cung|quan|vuc|dao vien|chien truong|dia gioi|bi canh|dong thien)\b/u.test(
      title,
    );
  if (!locationTitle) return false;
  return /\b(dao trang|dia diem|dia vuc|khu vuc|toa lac|khong gian|noi dat|noi gan)\b/u.test(
    lead,
  );
}

function hasCharacterProfileMarkers(lead) {
  return (
    /^##\s+(?:tinh cach|ngoai hinh|than phan|xuat than|canh gioi|tu vi|thong tin co ban|quan niem|dong co)\b/mu.test(
      lead,
    ) ||
    /\*\*(?:ten|danh hieu|canh gioi|tu vi|chu ng toc|vai tro):\*\*/u.test(
      lead,
    )
  );
}

function headingTitle(content, fallback) {
  return content.match(/^#\s+(.+)$/mu)?.[1]?.trim() || fallback;
}

function normalizeText(value) {
  return String(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLowerCase();
}
