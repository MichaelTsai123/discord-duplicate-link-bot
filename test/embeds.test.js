import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEmbed, configEmbed, duplicateButtons, duplicateEmbed, EMBED_COLORS } from '../src/embeds.js';
import { getPersona } from '../src/personas.js';
import { normalizeSettings } from '../src/settings.js';

const persona = getPersona('nicole');
const earliest = { authorId: '111', channelId: '222', messageId: '333', createdAt: 1766753100000 };

test('duplicate embed is colored and lays out occurrence fields', () => {
  const data = duplicateEmbed(persona, [{ earliest, count: 2, platform: 'twitter' }], '999', 'https://example.com/nicole.png', '222').toJSON();
  assert.equal(data.color, EMBED_COLORS.duplicate);
  assert.equal(data.title, '♻️ 舊情報回收成功！');
  assert.ok(data.fields.some((field) => field.name.includes('首次提供者')));
  assert.ok(data.fields.some((field) => field.value.includes('Twitter / X')));
  assert.equal(data.footer.text, '狡兔屋情報檔案');
  assert.ok(data.fields.some((field) => field.value.includes('2 次')));
  assert.equal(data.thumbnail.url, 'https://example.com/nicole.png');
  assert.equal(duplicateButtons([{ earliest }], '999')[0].toJSON().components[0].label, '查看原始情報');
});

test('check and config embeds use distinct colors and structured fields', () => {
  const missing = checkEmbed(persona, { earliest: null, count: 0, guildId: '999', platform: 'youtube' }).toJSON();
  assert.equal(missing.color, EMBED_COLORS.missing);
  const config = configEmbed(persona, {
    scope: 'guild', channelId: null, settings: normalizeSettings({})
  }).toJSON();
  assert.equal(config.color, EMBED_COLORS.config);
  assert.ok(config.fields.some((field) => field.value.includes('Twitter / X')));
  assert.ok(config.fields.some((field) => field.value.includes('回收反應')));
  assert.ok(config.fields.some((field) => field.value.includes('未啟用')));
});
