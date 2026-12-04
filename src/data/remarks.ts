interface RemarkRule { verb?: string; kind?: string; area?: string; class?: string; lines: readonly string[] }
const RULES: readonly RemarkRule[] = [
  { verb: 'eat', kind: 'box', lines: ['木の箱は食べられないよ！', 'かたくて、はがびっくりしちゃう。'] },
  { verb: 'talk', kind: 'box', lines: ['<ruby>返事<rt>へんじ</rt></ruby>があるわけないよね……。', '……しずかな子だね。'] },
  { verb: 'lift', kind: 'box', lines: ['ううっ、おもい！', 'うでが、ぷるぷる……。'] },
  { verb: 'kick', kind: 'box', lines: ['いたた！ 足は木よりやわらかい。'] },
  { verb: 'hit', kind: 'box', lines: ['手がじんじんするよ。'] },
  { verb: 'play', area: 'sitting', lines: ['いっしょにあそぶ子、いないかな。', 'いすはあそんでくれないね。'] },
  { verb: 'swim', lines: ['ここには水がないよ。', 'ゆかで、ばたばた。水はどこ？'] },
  { verb: 'fly', lines: ['ぱたぱた！ ちょっとだけとべた？'] },
  { verb: 'dance', lines: ['へへっ、へんなおどり！', '足がかってにうごいちゃう。'] },
  { verb: 'sing', lines: ['ららら〜♪ となりまできこえる？'] },
  { verb: 'think', lines: ['うーん。おやつのこと、かんがえてた。'] },
  { verb: 'read', lines: ['本をもっているつもり。ぺらっ。'] },
  { verb: 'study', lines: ['うんうん。あたまがあたたかい。'] },
  { verb: 'hide', lines: ['見えてない……よね？'] },
  { class: 'living', lines: ['その子も、びっくりしちゃうよ。', 'やさしくしてあげよう。'] },
  { kind: 'box', lines: ['この箱、かたいね。', '木のにおいがする。'] },
  { lines: ['ここでは、むずかしそう。', 'やってみたいけど、どうしよう。', 'あれれ。ちょっとちがうかな。'] },
];
export const TEXT = {
  high: '<ruby>高<rt>たか</rt></ruby>すぎて手が<ruby>届<rt>とど</rt></ruby>かない……。',
  locked: 'カギがかかっている。',
  gentle: '犬をけるなんて、かわいそうだ。',
  unknown: 'その<ruby>英語<rt>えいご</rt></ruby>はわからないな……。',
  japanese: '<ruby>英語<rt>えいご</rt></ruby>で入力してね（<ruby>半角<rt>はんかく</rt></ruby>）',
  blocked: 'ううっ、ここからうごかない！',
  distant: 'ちょっととおいな。近くへいってみよう。',
  busy: 'ちょっとまってね。いま、やっているよ。',
  path: 'あれ、そこまでいけないよ。',
};
export class Remarks {
  private rotations = new Map<RemarkRule, number>();
  choose(verb: string, kind?: string, area?: string): string {
    const living = kind === 'dog' || kind === 'person';
    const rule = RULES.find(r => (!r.verb || r.verb === verb) && (!r.kind || r.kind === kind) && (!r.area || r.area === area) && (!r.class || living))!;
    const i = this.rotations.get(rule) ?? 0;
    this.rotations.set(rule, i + 1);
    return rule.lines[i % rule.lines.length];
  }
}
