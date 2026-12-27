export const NICOLE_DIALOGUES = {
  duplicate: [
    '哎呀～這條情報妮可早就收過啦！看在交情上，這次就不收你情報費囉♡',
    '這份情報已經在帳本裡躺好啦，再貼一次也不會變成新情報喔。',
    '嘿嘿，狡兔屋的帳本可不會漏記。這一筆，之前就有人送來啦。',
    '舊情報回收成功！這次的情報費，妮可就大方地免單啦。'
  ],
  selfDuplicate: [
    '欸？這不是你自己之前送來的情報嗎？妮可可是記得一清二楚喔。',
    '同一份情報送兩次，情報費可不會變成雙倍啦。',
    '帳本上寫著你的名字呢，這次就當你來複習舊情報吧。'
  ],
  frequentDuplicate: [
    '這條情報已經來回收好幾次啦，看來大家都很喜歡它呢。',
    '帳本都快被這一筆磨出痕跡啦，舊情報人氣真高。',
    '又見面啦！這份情報在狡兔屋可是熟面孔了。'
  ],
  oldDuplicate: [
    '哇，這可是壓在帳本深處的舊情報，居然又被翻出來啦。',
    '隔了這麼久還能重逢，這份情報的保存期限真長呢。',
    '狡兔屋的舊檔案被你挖出來啦，這一筆可是很有年紀喔。'
  ],
  checkFound: [
    '帳本裡有這一筆，還是熱騰騰的舊情報呢～',
    '找到了！妮可的情報帳本可不是擺好看的。',
    '這一筆早就登記在案，情報費就不用再付第二次啦。'
  ],
  checkMissing: [
    '帳本裡還沒有這一筆呢！看來是有價值的新情報？',
    '翻遍帳本都沒找到，這份情報說不定能賣個好價錢喔。',
    '尚無紀錄。第一次送來的情報，妮可會好好收下。'
  ],
  settingsSaved: [
    '設定完成！妮可已經把新規則寫進帳本啦。',
    '好啦，回收範圍更新完成，情報費照舊不收。',
    '帳本更新成功，接下來就交給妮可盯著吧。'
  ],
  permissionDenied: [
    '這本帳可不是誰都能改的喔，需要「管理伺服器」權限才行。',
    '哎呀，情報屋的鑰匙不在你手上呢。先請管理員來吧。'
  ]
};

export function pickDialogue(lines, random = Math.random) {
  return lines[Math.floor(random() * lines.length)] ?? lines[0];
}

export function duplicateDialogue({ currentAuthorId, duplicates, now = Date.now(), random = Math.random }) {
  const first = duplicates[0];
  if (!first) return pickDialogue(NICOLE_DIALOGUES.duplicate, random);
  if (currentAuthorId && duplicates.every(({ earliest }) => earliest.authorId === currentAuthorId)) {
    return pickDialogue(NICOLE_DIALOGUES.selfDuplicate, random);
  }
  if (duplicates.some(({ count }) => count >= 5)) {
    return pickDialogue(NICOLE_DIALOGUES.frequentDuplicate, random);
  }
  if (now - first.earliest.createdAt >= 30 * 24 * 60 * 60 * 1000) {
    return pickDialogue(NICOLE_DIALOGUES.oldDuplicate, random);
  }
  return pickDialogue(NICOLE_DIALOGUES.duplicate, random);
}
