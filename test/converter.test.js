const assert = require('node:assert/strict');
const { convert } = require('../converter');

const secret = 'SECRET_COOKIE_VALUE';
const profile = {
  settings: { cookie: secret, token: secret },
  accounts: { items: [{ cookie: secret, accessToken: secret }] },
  followUserTags: [],
  followUsers: [
    {
      siteId: 'huya',
      roomId: '123',
      id: 'huya_123',
      userName: '测试主播',
      face: 'https://avatar.example/a.jpg?token=SECRET_FACE#fragment',
      addTime: '2026-12-20 10:00:00',
      tag: '全部',
      cookie: secret,
      roomTitle: '不会输出的房间标题',
      roomCover: 'https://cover.example/secret.jpg?token=SECRET_COVER',
    },
    {
      siteId: 'kuaishou',
      roomId: 'ks-1',
      id: 'kuaishou_ks-1',
      userName: '不支持站点',
    },
  ],
  histories: [
    {
      siteId: 'douyu',
      roomId: '456',
      id: 'douyu_456',
      userName: '观看记录',
      face: '',
      updateTime: '2026-12-20T10:00:00Z',
      cookie: secret,
    },
  ],
};

const favorites = convert(profile, { kind: 'favorites' });
assert.equal(favorites.accepted, 1);
assert.equal(favorites.skipped, 1);
assert.equal(favorites.rows[0].face, 'https://avatar.example/a.jpg');
assert.equal(favorites.rows[0].cookie, undefined);
assert.equal(favorites.rows[0].roomTitle, undefined);
assert.equal(favorites.rows[0].roomCover, undefined);
assert.ok(!favorites.json.includes(secret));
assert.ok(!favorites.json.includes('SECRET_FACE'));
assert.ok(!favorites.json.includes('SECRET_COVER'));

const history = convert(profile, { kind: 'history' });
assert.equal(history.accepted, 1);
assert.equal(history.rows[0].updateTime, '2026-12-20T10:00:00Z');
assert.equal(history.rows[0].cookie, undefined);
assert.ok(!history.json.includes(secret));

const blockedUser = 'user:blocked-name';
const shieldProfile = {
  accounts: { items: [{ cookie: secret }] },
  shieldPresets: [{ name: '预设', value: { keywords: ['preset-word'] } }],
  danmuShield: {
    keywords: [
      'b',
      '/r1/',
      'a',
      'a',
      '/r2/',
      'bad\nword',
      `/${'x'.repeat(65)}/`,
    ],
    users: ['blocked-name'],
    userGroups: { douyu: ['blocked-name'] },
    raw: [blockedUser],
  },
};

const keywords = convert(shieldProfile, { kind: 'keywords' });
assert.deepEqual(keywords.rows, ['b', 'a', 'r1', 'r2']);
assert.equal(keywords.total, 7);
assert.equal(keywords.accepted, 4);
assert.equal(keywords.skipped, 3);
assert.equal(keywords.regexConverted, 2);
assert.equal(keywords.excludedUsers, 1);
assert.equal(keywords.excludedPresets, 1);
assert.ok(!keywords.json.includes('/r1/'));
assert.ok(!keywords.json.includes(blockedUser));
assert.ok(!keywords.json.includes('preset-word'));
assert.ok(!keywords.json.includes(secret));
assert.deepEqual(JSON.parse(keywords.json), ['b', 'a', 'r1', 'r2']);

const cappedInput = {
  danmuShield: {
    keywords: [
      ...Array.from({ length: 250 }, (_, index) => `p${index}`),
      ...Array.from({ length: 10 }, (_, index) => `/r${index}/`),
    ],
  },
};
const capped = convert(cappedInput, { kind: 'keywords' });
assert.equal(capped.accepted, 256);
assert.equal(capped.rows[249], 'p249');
assert.deepEqual(capped.rows.slice(250), ['r0', 'r1', 'r2', 'r3', 'r4', 'r5']);
assert.equal(capped.truncated, 4);

const legacy = convert(['keyword:广告', blockedUser, '普通词'], { kind: 'keywords' });
assert.deepEqual(legacy.rows, ['广告', '普通词']);
assert.equal(legacy.excludedUsers, 1);

console.log('converter tests passed');
