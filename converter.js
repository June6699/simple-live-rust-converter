// Flutter Simple Live 配置包 -> Rust simple_live_desktop 可导入列表。
// 纯数据转换，不访问网络，也不读取或输出账号、Cookie 和设置。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SimpleLiveRustConverter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SUPPORTED_SITES = new Set(['bilibili', 'huya', 'douyu', 'douyin']);
  const ROOM_ID_RE = /^[A-Za-z0-9_-]{1,512}$/;
  const RFC_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  const LOCAL_TIME_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?$/;
  const LIMITS = { rowBytes: 64 * 1024, fileBytes: 8 * 1024 * 1024, maxRows: 50000 };
  const KEYWORD_LIMITS = { maxCount: 256, maxBytes: 64 * 1024, maxUnits: 64 };
  const KEYWORD_PREFIX = 'keyword:';
  const USER_PREFIX = 'user:';

  function isTime(value) {
    if (typeof value !== 'string' || value.length < 19 || value.length > 35) return false;
    if (!RFC_TIME_RE.test(value) && !LOCAL_TIME_RE.test(value)) return false;
    const datePart = value.slice(0, 10);
    const parsed = new Date(datePart + 'T00:00:00Z');
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === datePart;
  }

  function validTagName(value) {
    return typeof value === 'string' && value.trim().length > 0 &&
      value.length <= 512 && !/[\u0000-\u001F\u007F]/.test(value);
  }

  function asArray(value) {
    return Array.isArray(value) ? value : null;
  }

  function extractList(input, kind) {
    if (Array.isArray(input)) {
      return { rows: input, tagGroups: [] };
    }
    if (!input || typeof input !== 'object') {
      throw new Error('JSON 顶层不是关注数组或 Simple Live 配置对象');
    }

    const wrapped = input.data && typeof input.data === 'object' ? input.data : null;
    const source = wrapped || input;
    const keys = kind === 'history'
      ? ['histories', 'history']
      : ['followUsers', 'favorites', 'follows'];

    let rows = null;
    for (const key of keys) {
      const candidate = asArray(source[key]);
      if (candidate) {
        rows = candidate;
        break;
      }
    }
    if (!rows && Array.isArray(source)) rows = source;
    if (!rows) {
      throw new Error(kind === 'history'
        ? '未找到 histories/history 数组'
        : '未找到 followUsers/favorites 数组');
    }

    return {
      rows,
      tagGroups: asArray(source.followUserTags) || asArray(source.tags) || [],
    };
  }

  function buildTagIndex(groups) {
    const members = new Map();
    for (const group of groups) {
      if (!group || typeof group !== 'object' || !validTagName(group.tag)) continue;
      let userIds = group.userId;
      if (typeof userIds === 'string') userIds = [userIds];
      if (!Array.isArray(userIds)) continue;

      for (const id of userIds) {
        if (typeof id !== 'string' || !id) continue;
        if (!members.has(id)) members.set(id, []);
        const names = members.get(id);
        if (!names.includes(group.tag)) names.push(group.tag);
      }
    }
    return members;
  }

  function cleanName(value, fallback) {
    if (typeof value === 'string' && value.length <= 512 &&
        !/[\u0000-\u001F\u007F]/.test(value)) {
      return value;
    }
    return fallback;
  }

  function cleanFace(value) {
    if (typeof value !== 'string' || value.length > 4096 ||
        /[\u0000-\u001F\u007F]/.test(value)) {
      return '';
    }

    // 与 Rust 导入端一致：不保留头像 URL 的查询参数、片段和用户信息。
    const withoutQuery = value.split(/[?#]/)[0];
    const tail = withoutQuery.includes('://')
      ? withoutQuery.split('://')[1]
      : withoutQuery.replace(/^\/+/, '');
    const authority = tail.split('/')[0];
    if (authority.includes('@')) return '';
    return withoutQuery;
  }

  function isRegexDelimited(word) {
    return word.length > 2 && word.startsWith('/') && word.endsWith('/');
  }

  function normalizeKeyword(raw) {
    if (typeof raw !== 'string') return { valid: false, regex: false, word: '' };

    let word = raw.trim();
    let regex = false;
    if (isRegexDelimited(word)) {
      word = word.slice(1, -1).trim();
      regex = true;
    }

    const valid = word.length > 0 &&
      word.length <= KEYWORD_LIMITS.maxUnits &&
      !/[\u0000-\u001F\u007F]/.test(word);
    return { valid, regex, word };
  }

  function extractKeywords(input) {
    if (Array.isArray(input)) {
      return { entries: input, excludedUsers: 0, excludedPresets: 0 };
    }
    if (!input || typeof input !== 'object') {
      throw new Error('JSON 顶层不是屏蔽词数组或 Simple Live 配置对象');
    }

    const wrapped = input.data && typeof input.data === 'object' && !Array.isArray(input.data)
      ? input.data
      : null;
    const source = wrapped || input;
    const shields = [source.danmuShield, source.shield]
      .filter((item) => item && typeof item === 'object' && !Array.isArray(item));

    for (const shield of shields) {
      if (Array.isArray(shield.keywords)) {
        return {
          entries: shield.keywords,
          excludedUsers: Array.isArray(shield.users) ? shield.users.length : 0,
          excludedPresets: Array.isArray(source.shieldPresets) ? source.shieldPresets.length : 0,
        };
      }
    }

    const rawEntries = shields
      .map((shield) => shield.raw)
      .find((items) => Array.isArray(items)) ||
      (Array.isArray(source.shield) ? source.shield : null) ||
      (Array.isArray(source.keywords) ? source.keywords : null);

    if (!rawEntries) {
      throw new Error('未找到 danmuShield.keywords 屏蔽词数组');
    }

    let excludedUsers = 0;
    const entries = [];
    for (const item of rawEntries) {
      if (typeof item === 'string' && item.trimStart().startsWith(USER_PREFIX)) {
        excludedUsers += 1;
        continue;
      }
      if (typeof item === 'string' && item.trimStart().startsWith(KEYWORD_PREFIX)) {
        entries.push(item.trimStart().slice(KEYWORD_PREFIX.length));
      } else {
        entries.push(item);
      }
    }

    return {
      entries,
      excludedUsers,
      excludedPresets: Array.isArray(source.shieldPresets) ? source.shieldPresets.length : 0,
    };
  }

  function convertKeywords(input) {
    const extracted = extractKeywords(input);
    const entries = extracted.entries;
    let excludedUsers = extracted.excludedUsers;
    const excludedPresets = extracted.excludedPresets;
    const plainCandidates = [];
    const regexCandidates = [];
    const skippedRows = [];
    const reasons = {};
    let invalid = 0;
    let duplicates = 0;
    let truncated = 0;
    let byteTruncated = 0;
    let regexConverted = 0;

    function skip(index, reason) {
      reasons[reason] = (reasons[reason] || 0) + 1;
      skippedRows.push({ index, id: '', reason });
    }

    entries.forEach((rawEntry, index) => {
      let raw = rawEntry;
      if (typeof raw === 'string') {
        const trimmedStart = raw.trimStart();
        if (trimmedStart.startsWith(USER_PREFIX)) {
          excludedUsers += 1;
          return;
        }
        if (trimmedStart.startsWith(KEYWORD_PREFIX)) {
          raw = trimmedStart.slice(KEYWORD_PREFIX.length);
        }
      }

      const normalized = normalizeKeyword(raw);
      if (!normalized.valid) {
        invalid += 1;
        skip(index, 'invalid_keyword');
        return;
      }

      if (normalized.regex) regexConverted += 1;
      const candidate = { word: normalized.word, index };
      if (normalized.regex) {
        regexCandidates.push(candidate);
      } else {
        plainCandidates.push(candidate);
      }
    });

    const words = [];
    const seen = new Set();
    for (const candidate of [...plainCandidates, ...regexCandidates]) {
      if (seen.has(candidate.word)) {
        duplicates += 1;
        skip(candidate.index, 'duplicate');
        continue;
      }
      if (words.length >= KEYWORD_LIMITS.maxCount) {
        truncated += 1;
        skip(candidate.index, 'keyword_limit');
        continue;
      }
      seen.add(candidate.word);
      words.push(candidate.word);
    }

    let json = JSON.stringify(words);
    const encoder = new TextEncoder();
    while (words.length > 0 && encoder.encode(json).length > KEYWORD_LIMITS.maxBytes) {
      words.pop();
      byteTruncated += 1;
      truncated += 1;
      json = JSON.stringify(words);
    }

    const bytes = encoder.encode(json).length;
    const skipped = invalid + duplicates + truncated;

    return {
      kind: 'keywords',
      rows: words,
      total: entries.length,
      accepted: words.length,
      skipped,
      skippedRows,
      reasons,
      invalid,
      duplicates,
      truncated,
      byteTruncated,
      regexConverted,
      excludedUsers,
      excludedPresets,
      keywordLimit: KEYWORD_LIMITS.maxCount,
      bytes,
      tooLarge: bytes > KEYWORD_LIMITS.maxBytes,
      json,
    };
  }

  function convert(input, options = {}) {
    const kind = options.kind === 'history'
      ? 'history'
      : options.kind === 'keywords'
        ? 'keywords'
        : 'favorites';

    if (kind === 'keywords') return convertKeywords(input);

    const extracted = extractList(input, kind);
    const tagIndex = kind === 'favorites' ? buildTagIndex(extracted.tagGroups) : new Map();
    const seen = new Set();
    const rows = [];
    const skipped = [];
    const reasons = {};
    let fixedId = 0;
    let omittedTime = 0;
    let multiTagUsers = 0;
    let primaryTagFromRelation = 0;

    function skip(index, id, reason) {
      reasons[reason] = (reasons[reason] || 0) + 1;
      skipped.push({ index, id: String(id || ''), reason });
    }

    extracted.rows.forEach((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        skip(index, '', 'invalid_record');
        return;
      }

      const site = item.siteId;
      const rawRoomId = item.roomId;
      const roomId = rawRoomId === null || rawRoomId === undefined ? '' : String(rawRoomId);
      const originalId = typeof item.id === 'string' ? item.id : '';

      if (!SUPPORTED_SITES.has(site)) {
        skip(index, originalId || `${site}_${roomId}`, 'unsupported_site');
        return;
      }
      if (!ROOM_ID_RE.test(roomId)) {
        skip(index, originalId || `${site}_${roomId}`, 'invalid_room_id');
        return;
      }

      const id = `${site}_${roomId}`;
      if (originalId && originalId !== id) fixedId += 1;

      const key = id;
      if (seen.has(key)) {
        skip(index, id, 'duplicate');
        return;
      }

      const userName = cleanName(item.userName, roomId);
      const face = cleanFace(item.face);

      if (kind === 'history') {
        if (!isTime(item.updateTime)) {
          skip(index, id, 'invalid_update_time');
          return;
        }
        seen.add(key);
        rows.push({ siteId: site, id, roomId, userName, face, updateTime: item.updateTime });
        return;
      }

      let addTime;
      if (item.addTime === null || item.addTime === undefined) {
        omittedTime += 1;
      } else if (isTime(item.addTime)) {
        addTime = item.addTime;
      } else {
        omittedTime += 1;
      }

      const relatedTags = tagIndex.get(id) || [];
      if (relatedTags.length > 1) multiTagUsers += 1;

      let tag = relatedTags.find((name) => name !== '全部');
      if (tag) {
        primaryTagFromRelation += 1;
      } else if (validTagName(item.tag) && item.tag !== '全部') {
        tag = item.tag;
      } else {
        tag = '全部';
      }

      seen.add(key);
      const row = { siteId: site, id, roomId, userName, face };
      if (addTime) row.addTime = addTime;
      row.tag = tag;
      rows.push(row);
    });

    const json = JSON.stringify(rows);
    const bytes = new TextEncoder().encode(json).length;

    return {
      kind,
      rows,
      total: extracted.rows.length,
      accepted: rows.length,
      skipped: skipped.length,
      skippedRows: skipped,
      reasons,
      fixedId,
      omittedTime,
      multiTagUsers,
      primaryTagFromRelation,
      tagGroupCount: extracted.tagGroups.length,
      bytes,
      tooLarge: bytes > LIMITS.fileBytes || rows.length > LIMITS.maxRows,
      json,
    };
  }

  function convertText(text, options = {}) {
    const normalized = String(text).replace(/^\uFEFF/, '');
    let parsed;
    try {
      parsed = JSON.parse(normalized);
    } catch (error) {
      throw new Error('JSON 解析失败：' + error.message);
    }
    return convert(parsed, options);
  }

  return { convert, convertText, isTime, SUPPORTED_SITES, LIMITS, KEYWORD_LIMITS };
});
