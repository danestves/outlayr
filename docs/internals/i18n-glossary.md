# Translation glossary

Product terms for Italian, Dutch, Japanese and Korean. One rendering per term, everywhere: app, web app, site, emails and store listings. German, Spanish, French and Portuguese keep the words already in their dictionaries.

The marketing site translates with General Translation, not Intlayer. English lives in `apps/site/src/content`; `vp run i18n:translate` sends what changed to GT, whose "Outlayr" context group holds this glossary, and writes `apps/site/src/i18n`. `vp run i18n:check` fails when English changed without a translate run, and on the punctuation rules below. Fix a translation by editing its JSON, then `gt save-local` so the next run keeps it.

## Voice per language

| Language | Address | Notes |
|---|---|---|
| it | `tu` | Sentence case. Decimal comma. Quotes “ ”. |
| nl | `je` / `jij`, never `u` | Sentence case. Decimal comma. Keep `app`, `widget`, `tag` in English. |
| ja | です・ます | Never `あなた`: drop the subject. Full-width `。、「」`, half-width digits, no space between Japanese and Latin or digits. Buttons are short nouns (`保存`, `削除`). No `！`. |
| ko | 해요체 | Never `당신`: drop the subject. Follow 띄어쓰기. Buttons are short nouns (`저장`, `삭제`). No `!`. |

Everywhere: plain and calm, no exclamation marks, no em dashes, `…` as one character, `{placeholders}` verbatim. `Outlayr`, `Pro`, `Outlayr Pro`, `Apple Pay`, `Apple Wallet`, `Google Wallet`, `Apple Watch`, `iPhone`, `Android`, `Cashea` and `BCV` are never translated.

## Terms

A money account (cash, card, bank) and a person's sign-in account are different words in every language.

| English | it | nl | ja | ko |
|---|---|---|---|---|
| Log (tab) | Movimenti | Transacties | 履歴 | 내역 |
| Balances (tab) | Saldi | Saldo's | 残高 | 잔액 |
| Insights (tab) | Statistiche | Inzichten | 分析 | 분석 |
| Settings | Impostazioni | Instellingen | 設定 | 설정 |
| Entry, transaction | movimento | transactie | 記録 | 기록 |
| Expense | spesa | uitgave | 支出 | 지출 |
| Income | entrata | inkomsten | 収入 | 수입 |
| Spent | Speso | Uitgegeven | 支出 | 지출 |
| Left | Rimasto | Over | 残り | 남음 |
| In / Out | Entrate / Uscite | Bij / Af | 収入 / 支出 | 수입 / 지출 |
| Net | Netto | Netto | 収支 | 수지 |
| Net worth | patrimonio netto | nettovermogen | 純資産 | 순자산 |
| Money account | conto | rekening | 口座 | 계좌 |
| Sign-in account | account | account | アカウント | 계정 |
| Category | categoria | categorie | カテゴリ | 카테고리 |
| Subcategory | sottocategoria | subcategorie | サブカテゴリ | 하위 카테고리 |
| Budget | budget | budget | 予算 | 예산 |
| Overall limit | limite totale | totale limiet | 全体の上限 | 전체 한도 |
| Category limit | limite per categoria | limiet per categorie | カテゴリ別の上限 | 카테고리 한도 |
| Transfer (own accounts) | trasferimento | overboeking | 振替 | 이체 |
| Fee | commissione | kosten | 手数料 | 수수료 |
| Late fee | mora | boete | 延滞料 | 연체료 |
| Installment (one payment) | rata | termijn | 分割の回 (`第3回`) | 회차 (`3회차`) |
| Installment plan, buy in installments | pagamento a rate, comprare a rate | betalen in termijnen | 分割払い | 할부 |
| Subscription | abbonamento | abonnement | サブスク | 구독 |
| Recurring | ricorrente | terugkerend | 繰り返し | 반복 |
| Bill | bolletta | vaste last | 請求 | 청구서 |
| Upcoming | In arrivo | Gepland | 今後の予定 | 예정 |
| Due | in scadenza | vervalt | 期日 | 납부일 |
| Paid / Paid off | pagato / saldato | betaald / afbetaald | 支払い済み / 完済 | 결제 완료 / 상환 완료 |
| Goal | obiettivo | spaardoel | 目標 | 목표 |
| Savings | risparmi | spaargeld | 貯金 | 저축 |
| Debts (feature) | Debiti e crediti | Schulden | 貸し借り | 빌린 돈·빌려준 돈 |
| I owe / Owes me | Devo / Mi deve | Ik moet betalen / Ik krijg nog | 借りている / 貸している | 빌린 돈 / 빌려준 돈 |
| Profile | profilo | profiel | プロフィール | 프로필 |
| Shared profile | profilo condiviso | gedeeld profiel | 共有プロフィール | 공유 프로필 |
| Join | unisciti | deelnemen | 参加する | 참여하기 |
| Free plan | piano gratuito | gratis abonnement | 無料プラン | 무료 플랜 |
| Free trial | prova gratuita | gratis proefperiode | 無料トライアル | 무료 체험 |
| Lifetime | A vita | Levenslang | 買い切り | 평생 이용권 |
| Capture (AI quota unit) | acquisizione | vastlegging | AI入力 | AI 입력 |
| Receipt | scontrino | bon | レシート | 영수증 |
| Receipt scan | scansione dello scontrino | bon scannen | レシート読み取り | 영수증 스캔 |
| Voice entry | inserimento vocale | spraakinvoer | 音声入力 | 음성 입력 |
| Sentence entry | frase | zin | 文で入力 | 문장 입력 |
| Auto-log | registrazione automatica | automatisch vastleggen | 自動記録 | 자동 기록 |
| Bank notification | notifica della banca | bankmelding | 銀行の通知 | 은행 알림 |
| Notification | notifica | melding | 通知 | 알림 |
| Reminder | promemoria | herinnering | リマインダー | 리마인더 |
| Merchant | esercente | winkel | 支払先 | 사용처 |
| Tag | tag | tag | タグ | 태그 |
| Ledger (marketing) | registro delle spese | huishoudboekje | 家計簿 | 가계부 |
| Cash | contanti | contant geld | 現金 | 현금 |
| Currency | valuta | valuta | 通貨 | 통화 |
| Main currency | valuta principale | hoofdvaluta | メイン通貨 | 기본 통화 |
| Exchange rate | tasso di cambio | wisselkoers | 為替レート | 환율 |
| Balance | saldo | saldo | 残高 | 잔액 |
| Opening balance | saldo iniziale | beginsaldo | 初期残高 | 초기 잔액 |
| Adjustment | rettifica | correctie | 残高調整 | 잔액 조정 |
| Recap | Riepilogo | Terugblik | まとめ | 요약 |
| Widget | widget | widget | ウィジェット | 위젯 |
| Watch (short label) | Orologio | Horloge | ウォッチ | 워치 |
| Export / Import | Esporta / Importa | Exporteren / Importeren | エクスポート / インポート | 내보내기 / 가져오기 |
| Restore | Ripristina | Herstellen | 復元 | 복원 |
| Delete | Elimina | Verwijderen | 削除 | 삭제 |
| Undo | Annulla | Ongedaan maken | 元に戻す | 실행 취소 |
| Sync | sincronizzazione | synchronisatie | 同期 | 동기화 |
| Sign in / Sign out | Accedi / Esci | Inloggen / Uitloggen | ログイン / ログアウト | 로그인 / 로그아웃 |
| Create account | Crea account | Account aanmaken | アカウント作成 | 계정 만들기 |
| Delete account | Elimina account | Account verwijderen | アカウント削除 | 계정 삭제 |
| Policy changes | Modifiche alle informative | Wijzigingen in ons beleid | ポリシーの変更 | 정책 변경 |
| Privacy policy | Informativa sulla privacy | Privacybeleid | プライバシーポリシー | 개인정보 처리방침 |
| Terms | Termini di servizio | Gebruiksvoorwaarden | 利用規約 | 이용약관 |

Outlayr has no envelope feature: "envelope" shows up only in copy about other apps, so render it as those apps name it.
