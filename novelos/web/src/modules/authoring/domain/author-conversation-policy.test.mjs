import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAuthorConversationLanguage, shouldApplyAuthorConversationSkill } from './author-conversation-policy.mjs';

test('Vietnamese author message or project default resolves Vietnamese language', () => {
  assert.equal(resolveAuthorConversationLanguage({ message: 'Hư Tướng là gì?' }), 'vi');
  assert.equal(resolveAuthorConversationLanguage({ projectDefaultLanguage: 'vi' }), 'vi');
});

test('conversation skill requires a saved yes, even for Vietnamese', () => {
  assert.equal(shouldApplyAuthorConversationSkill('vi', null), false);
  assert.equal(shouldApplyAuthorConversationSkill('vi', false), false);
  assert.equal(shouldApplyAuthorConversationSkill('vi', true), true);
  assert.equal(shouldApplyAuthorConversationSkill('other', true), false);
});

test('current English request overrides Vietnamese UI and project language', () => {
  assert.equal(resolveAuthorConversationLanguage({
    message: 'Please explain where sourceVersionId points',
    conversationLanguage: 'vi',
    projectDefaultLanguage: 'vi',
  }), 'other');
  assert.equal(resolveAuthorConversationLanguage({
    message: 'Trả lời bằng tiếng Anh nhé',
    conversationLanguage: 'vi',
  }), 'other');
});

test('technical Vietnamese question retains Vietnamese conversation', () => {
  assert.equal(resolveAuthorConversationLanguage({
    message: 'sourceVersionId đang trỏ đâu?',
    conversationLanguage: 'en',
  }), 'vi');
});

test('built-in Vietnamese quick action does not override an English author preference', () => {
  assert.equal(resolveAuthorConversationLanguage({
    message: 'Viết tiếp chính văn từ đúng điểm đang dừng',
    messageIsPreset: true,
    conversationLanguage: 'en',
    projectDefaultLanguage: 'vi',
  }), 'other');
});
