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

console.log('converter tests passed');
