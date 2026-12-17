# NFR Proof 設計書

Codegeist 2026 向け・2026年12月17日
状態　設計レビュー反映済み。Forge 上の動作は未検証。

## 1. 企画

サービス名は NFR Proof。開発チームが「非機能要件を満たした」と判断する前に、Jira の課題にひもづく性能試験が、要求された条件を実際に検証したか確認する Forge アプリ。

例として、API の応答時間が p95 で 200ms 以下、100 仮想ユーザーで 10 分という要件がある。添付された試験結果は 10 仮想ユーザーで 1 分、p95 は 180ms。測定値だけを見ると良好でも、要求条件を検証できていない。画面は「条件不足」と不足箇所を表示し、再試験の Jira 課題案を提示する。

対象はリリース前の開発者、QA、テックリード。リリース可否を自動承認する用途には使わない。要件の解釈と証拠の妥当性は担当者が確認する。

### 名称

NFR は Non-Functional Requirements（非機能要件）。Proof は検証根拠を表す。開発用識別子は nfr-proof とする。画面では「NFR Proof | Performance evidence for Jira」と表記する。

2026年12月17日の一般 Web・Atlassian Marketplace を含む検索では、完全一致の製品を確認できなかった。検索は網羅的ではない。商標、ドメイン、GitHub の同名確認は未完了で、利用可能性は保証しない。公開前に J-PlatPat と各サービスの検索で確認する。Proof は法的・数学的な完全証明を意味する表示には使わない。

## 2. ハッカソン方針

| 項目 | 方針 |
| --- | --- |
| 主カテゴリ | Apps for Software Teams |
| 必須基盤 | Forge 上で動く Jira アプリ。Confluence は同じサイトで任意連携 |
| 追加賞 | Best Agents を優先。rovo:agent と読み取り用 action を実装して実際に質問する |
| 後回し | Atlassian MCP、Teamwork Graph、Marketplace 公開。別賞にはそれぞれ固有の条件がある |
| 提出 | インストールリンク、設定・テスト手順、英語の説明、公開 YouTube デモ動画 |
| 締切 | 2026年12月22日 12:00 PST、2026年12月23日 05:00 JST |

公式ルールでは Forge と少なくとも一つの Atlassian 製品・機能の連携が必要。Rovo は本賞の必須条件ではない。Best Agents は rovo:agent、rovo:agentConnector、または他のエージェントから使える rovo:skill と rovo:action の組み合わせが対象。採賞は保証されない。動画は 5 分未満を目安に作る。審査は技術実装、設計、影響、独創性、プレゼンテーションを等しく評価する。

## 3. スコープ

### 最小完成範囲

- Jira 課題画面のパネルから性能要件を入力・確認する。
- k6 の集計 JSON と試験条件メタデータをインポートする。
- 要件と証拠を照合し、条件不足、未達、試験範囲で達成、未確認を理由付きで表示する。
- 不足条件に基づく再試験課題の案を表示し、ユーザーが確認して Jira に作成する。
- 例示データの投入と任意データの入力を両方動かす。
- Rovo から課題キーを指定して判定結果と根拠を読み取る。

### 拡張

Confluence の指定ページから要件候補を抽出し、原文へのリンクとともに提示する。AI 抽出を実装する場合も候補を人が承認してから評価に使用する。まず構造化入力で完走させる。Confluence 連携や自動抽出が未完成でも Jira 単体の機能は利用できる。

### 対象外

自動負荷試験、任意 URL へのスキャン、セキュリティ診断、全非機能要件の網羅、法令適合の保証、外部 CI への書き込み。汎用テスト管理製品の置き換えも行わない。

## 4. 利用の流れ

1. ユーザーが Jira の対象課題を開き、NFR パネルで要件を確認する。
2. 集計 JSON と条件メタデータを投入する。画面で対象 API、環境、版、試験時間、負荷条件を確認する。
3. 判定画面で要求と証拠を並べる。各条件に一致、不一致、不明を表示する。
4. 不足があれば再試験案を開く。ユーザーが内容を編集し、確認して Jira 課題を作る。
5. Rovo で「APP-123 の性能要件を検証できた？」と聞く。エージェントは同じ判定を取得し、根拠と Jira 画面へのリンクを返す。

## 5. 構成

Forge の jira:issuePanel に Custom UI を配置し、resolver 経由で Forge 関数を呼び出す。判定ロジックは UI と Rovo action で共有する。Forge のストレージをインストール単位で使用し、課題 ID に要件、証拠、判定履歴をひもづける。保存先の具体 API と容量制限は実装時に確認する。

| 部品 | 責務 |
| --- | --- |
| Jira issue panel | 要件入力、証拠投入、比較表、課題作成確認 |
| Resolver | 入力検証、権限確認、保存、Jira API 呼び出し |
| Evaluation core | 条件照合と数値判定。入力に対して決定的に動く純粋関数 |
| Forge storage | 要件版、証拠、判定スナップショット、作成課題 ID |
| Rovo agent / action | 課題キーから権限内の判定結果を取得して説明 |

Jira は必須、Confluence は任意の複数製品対応として設計する。全機能のテストには同一サイトで両製品を利用可能にする。Confluence の未導入や権限不足では要件の手入力へ案内する。

## 6. データ設計

要件には識別子、版、対象課題、指標、比較演算子、単位、閾値、対象 API、環境、対象ビルド、負荷方式、設定仮想ユーザー数、継続時間、最低サンプル数、原文リンク、確認者を保存する。未確定条件は推測で補完しない。

~~~json
{
  "requirementId": "NFR-001",
  "revision": 1,
  "issueKey": "APP-123",
  "metric": "http_req_duration.p95",
  "operator": "<=",
  "thresholdMs": 200,
  "endpoint": "GET /orders",
  "environment": "staging",
  "build": "release-42",
  "loadMode": "constant-vus",
  "configuredVUs": 100,
  "durationSeconds": 600,
  "minSamples": 1000,
  "approved": true
}
~~~

証拠は run ID、対象課題、指標、測定値、単位、サンプル数、設定条件、実測時間、取得元、取得日時、入力者、元データのハッシュを保持する。試験結果のハッシュは保存後の変更検知に使い、試験の真正性を保証するものではない。

~~~json
{
  "runId": "run-10vu",
  "issueKey": "APP-123",
  "metric": "http_req_duration.p95",
  "valueMs": 180,
  "samples": 1500,
  "endpoint": "GET /orders",
  "environment": "staging",
  "build": "release-42",
  "loadMode": "constant-vus",
  "configuredVUs": 10,
  "durationSeconds": 60,
  "source": "manual-k6-import",
  "provenance": "user-declared"
}
~~~

k6 の標準集計から全試験条件を復元できるとは限らない。handleSummary と summaryTrendStats で p95 を出力し、試験スクリプトまたは CI で作る補助 JSON に設定と実行条件を記録する。エンドポイント別の指標はタグやサブメトリクスを使い、全リクエストの p95 を特定 API の値として扱わない。デモでは条件を手入力した場合はその旨を表示する。

## 7. 判定仕様

1. 要件未承認、証拠なし、必須値欠落、数値不正なら未確認とする。
2. 指標・単位・対象 API・環境・ビルド・負荷方式を照合する。
3. 設定負荷と時間が要求条件を満たすか確認する。MVP では設定 VU が一致し、対象の定常区間が必要時間以上の場合を対象にする。条件不一致や不明、サンプル不足は条件不足とする。
4. 条件が比較可能な場合だけ、p95 と閾値を比較する。閾値以下なら試験範囲で達成、超過なら未達とする。
5. 要件や証拠が更新されたら再評価する。過去の判定は要件版と証拠 ID に固定して残す。
6. MVP はユーザーが評価対象の試験実行を明示的に選ぶ。複数実行の値を混ぜない。選択した実行と評価日時を表示し、古い成功結果を自動で最新結果として扱わない。

| 証拠 | 結果 | 理由 |
| --- | --- | --- |
| 10 VU、60秒、180ms | 条件不足 | 100 VU と 600秒を検証していない |
| 100 VU、600秒、211ms | 未達 | 比較条件一致、200ms 超過 |
| 100 VU、600秒、190ms | 試験範囲で達成 | 比較条件一致、閾値以内 |
| 100 VU、600秒、190ms、別ビルド | 条件不足 | 対象ビルドの証拠がない |
| 結果なし、または p95 欠落 | 未確認 | 判定に必要な値がない |

VU は k6 の仮想ユーザー設定であり、同時接続数や実際のリクエスト量を保証しない。MVP は設定条件の比較であり、実負荷達成の証明にはならない。実測 VU・リクエスト数・エラー率・定常区間が取得できる場合は併記する。実負荷の検証が要件に含まれる場合、対応する実測値がなければ条件不足とする。

異なる条件で閾値を超えた場合は観測上の超過を表示できるが、要求条件での未達とは断定しない。要件の閾値だけが変わり、他条件が比較可能なら過去の測定値を再評価できる。

### インポートの実装方針

k6 の handleSummary で必要な値を専用 JSON に変換する。p95 は対象 API のタグ付きサブメトリクスから取り出し、取得できなければ欠損として扱う。試験スクリプト側で対象メトリクスとサンプル数の収集方法を定義する。補助メタデータの設定 VU と時間は設定値か実測値かを区別する。MVP は一定 VU の定常区間を明示した形式だけを受け付け、ランプや複数シナリオは未対応と表示する。

判定 API の入出力例

~~~json
{
  "status": "INSUFFICIENT",
  "requirementRevision": 1,
  "runId": "run-10vu",
  "checks": [
    {"field": "configuredVUs", "expected": 100, "actual": 10, "result": "MISMATCH"},
    {"field": "durationSeconds", "expected": 600, "actual": 60, "result": "MISMATCH"}
  ],
  "observedMetricMs": 180
}
~~~

内部ステータスは UNVERIFIED、INSUFFICIENT、FAIL、PASS の四つ。数値の単位は ms に正規化する。未知の指標や負数、非有限値は拒否する。PASS は選択した証拠の範囲に限定し、リリース承認フラグには接続しない。

## 8. 画面と操作

### 判定パネル

- 上部に対象課題、要件版、判定、最終評価時刻を表示する。
- 中央に要求値と試験値を並べ、条件ごとに一致・不一致・不明を文字でも示す。
- 下部に証拠の取得元、入力者、元データの参照情報を表示する。
- 操作は「証拠を追加」「再評価」「再試験課題の案を見る」を用意する。

### 課題作成

例として「APP-123 の性能再試験」を生成し、100 VU、600秒、対象環境、ビルド、p95 閾値、元課題へのリンクを本文に含める。作成前にユーザーが確認する。権限不足や API エラーは明示し、成功時に作成キーを表示する。重複防止キーを保存して再試行時に既存課題を確認する。タイムアウトで作成成否が不明なら自動で再作成せず、照合を案内する。

## 9. Rovo 設計

manifest に rovo:agent と action を定義する。action は GET の読み取り専用とし、issueKey を入力に受け、認可済みの最新判定、要件版、証拠 ID、不足条件、画面リンクを返す。実装関数は Jira パネルと同じ評価結果を利用する。action の入力型は string とし、課題キーを検証してから取得する。action の function と rovo:agent の actions 参照を manifest で結び、forge lint と実サイトで確認する。利用者の権限を確認できない呼び出しには結果を返さない。

会話例

- 「APP-123 の性能要件は確認できた？」
- 「何の試験が足りない？」
- 「その判断の根拠を見せて」

エージェントには未確認を達成に言い換えないこと、取得結果にない事実を作らないこと、課題キーが不明なら尋ねることを指示する。最終的な状態は判定関数が決める。Rovo からの課題自動作成は MVP に含めない。

公式仕様上、Forge の Rovo エージェントはインストール先の製品のデータを利用する。複数製品にアクセスする場合は互換性を構成して両製品にインストールする。Rovo の利用可否、権限、エージェント表示は実サイトで確認する。審査環境で利用できない場合も、Jira パネルで主機能を実演する。

## 10. セキュリティと運用

- 最小の Forge スコープを採用し、可能な Jira 操作は asUser で実行する。課題の閲覧・編集・作成権限を各操作で検証する。
- ストレージはユーザー権限を自動継承しない。課題へのアクセスを都度確認し、他プロジェクトや他ユーザーの証拠を漏らさない。
- Confluence 原文を参照するときはページ閲覧権限も確認する。閲覧権限を確認できない原文を共有保存しない。
- アップロードのサイズ、型、数値範囲、JSON スキーマを検証する。トークン、Cookie、個人情報を含む生ログは取り込まない。
- 文書や JSON 内の命令はデータとして扱う。AI を使う場合は入力を分離し、出力をスキーマ検証して人が承認する。
- 保存データの削除操作と保持期間を定める。MVP では試験データを手動削除可能にし、ログには機密値を出さない。

## 11. 検証と受入条件

| テスト | 期待結果 |
| --- | --- |
| 閾値内・条件一致 | 試験範囲で達成 |
| 閾値超過・条件一致 | 未達 |
| 閾値と同値 | <= の場合は達成 |
| 負荷、時間、環境、ビルド、指標の不一致 | 条件不足 |
| 欠損、非数値、未承認 | 未確認または入力拒否 |
| サンプル不足 | 条件不足 |
| 要件版更新 | 新版の判定を作り、旧版を保持 |
| 閲覧権限なし | 証拠を返さない |
| Jira 作成権限なし | 作成せず案を表示 |
| Rovo とパネル | 同じ権限・入力で同じ判定 |

ローカルの簡易検証では Node.js の HTTP サービスに同時処理枠を設け、10 と 100 のワーカーで測定した。再実行時の p95 は約 24ms と 278ms だった。条件不足、未達、欠損、環境違い、指標違い、サンプル不足、達成、境界値の 8 アサーションが通った。これは合成サービスと簡易判定の確認で、k6 実行、Forge、Jira、Rovo の結合試験は未実施。数値は実行環境によって変わる。

実装時は実際の k6 出力で単体テストを追加し、Forge 開発サイトで権限の異なるユーザー、インポート、課題作成、Rovo の順に確認する。試験条件の自己申告と CI 由来の証拠を区別する。

## 12. 競合と独創性

| 既存製品 | 公開情報で確認できる機能 | 本案との関係 |
| --- | --- | --- |
| Xray | 要件とテストの追跡、版・環境別の追跡 | 強い隣接競合。条件の比較でも競合し得る |
| Requira | 要件と結果の対応、変更時の影響追跡 | 要件管理と変更影響で重なる |
| k6 Performance Analytics for Jira | Jira 内で性能試験結果を可視化 | k6 と Jira の接続自体は既存 |

差別化仮説は、要求条件と試験条件の不一致を項目別に示し、不足条件を再試験の作業案へ変える小さな導線。既存製品に同等機能が存在しないとは確認できていない。公開説明を比較した段階で、競合製品を実際に操作した検証は未実施。審査では同一の入力例で、結果可視化から不足条件の発見、再試験課題作成までを示す。

## 13. 実装順

1. Atlassian アカウントで Forge CLI にログインし、開発サイトを準備する。既存アカウントを利用可能。必要なら forge site provision で 90 日のデモサイトを作る。
2. forge create で Jira パネルを作成し、forge lint、forge deploy、forge install を順に実行する。
3. 判定関数とテスト、構造化入力、保存、比較 UI を完成させる。
4. Jira 課題案と確認付き作成を実装し、権限と再試行を検証する。
5. Rovo の公式 hello world で利用可否を確認し、読み取り action を接続する。
6. 余力があれば Confluence 要件候補の取り込みを追加する。
7. 配布用インストールリンクを作り、別のテスト環境で手順を確認する。英語の説明と動画を用意する。

締切が近い場合は Jira パネルと判定・課題作成を優先する。Rovo が動かない場合は Best Agents を申告せず、実際に動いた機能だけを提出する。

## 14. デモ台本

- 0:00–0:30　180ms という良い数字でも試験条件が違う問題を示す。
- 0:30–1:30　Jira で要件と 10 VU の証拠を取り込み、条件不足を表示する。
- 1:30–2:20　100 VU の証拠を投入し、211ms の未達を表示する。
- 2:20–3:00　再試験課題案を確認し、Jira に作成する。
- 3:00–3:40　動作確認できた場合は Rovo で根拠を質問する。
- 3:40–4:15　対象ユーザー、競合との差の仮説、制限を説明する。

## 15. 自己設計レビューと反映

| 指摘 | 対応 |
| --- | --- |
| 測定値だけで合格を出す危険 | 条件照合と数値比較を分離した |
| 条件違いの超過を未達と誤認する | 観測上の超過と要求条件での判定を分けた |
| k6 集計だけで条件が分からない | 補助メタデータと自己申告表示を追加した |
| Rovo が判定を創作する | 読み取り専用 action と共通判定関数を採用した |
| Rovo が審査環境で使えない | Jira 単体で完走できる設計にした |
| 証拠の権限漏れと重複課題 | 操作時の権限確認と作成結果照合を追加した |
| 競合との差が弱い | 既存機能の重複を明記し、条件比較から再試験までを検証対象に絞った |
| 実装範囲が広い | 性能要件一種類を優先し、AI 抽出と外部連携を任意にした |

残課題は Forge ストレージの具体実装、権限設計の実環境確認、Rovo の表示と動作、k6 の実データ取り込み、配布リンクの動作確認。競合の機能差と利用者価値は未実証。現時点で本番リリースや賞の獲得を保証できない。

### 名称変更後の追加レビュー

| 指摘 | 対応 |
| --- | --- |
| Proof が完全な品質保証に見える | 試験範囲で達成と表示し、リリース承認は人が行う |
| 似た名前や競合の存在 | BMAD に NFR Evidence Audit という関連機能がある。名称の検索結果と機能の差別化は別途検証する |
| Rovo に依存すると審査で再現できない | Jira 単体を基本導線とし、Rovo の実動作を確認できた場合に追加賞へ応募する |

### 提出用の英語説明案

NFR Proof helps software teams check whether performance test evidence actually covers the conditions in a Jira requirement. It compares load, duration, environment and build before evaluating the response-time threshold. When evidence is insufficient, users can review a proposed retest issue. A Rovo agent can explain the same result when enabled.

実装後、動作確認できた機能だけを提出文に残す。

## 16. 参照

- Codegeist 公式ルール https://codegeist2026.devpost.com/rules
- Forge Rovo Agent https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
- Forge Action https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
- Rovo チュートリアル https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/
- 複数製品対応 https://developer.atlassian.com/platform/forge/app-compatibility/
- デモサイト https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/
- k6 カスタムサマリー https://grafana.com/docs/k6/latest/results-output/end-of-test/custom-summary/
- Xray https://docs.getxray.app/space/XRAY/301669656
- Requira https://marketplace.atlassian.com/apps/2831389750/requira-requirements-traceability-for-jira
- k6 Performance Analytics https://marketplace.atlassian.com/apps/2490465905/k6-performance-analytics-for-jira

- BMAD の関連機能 https://bmad-code-org.github.io/bmad-method-test-architecture-enterprise/how-to/brownfield/use-tea-for-enterprise/
- 商標の予備調査 https://www.j-platpat.inpit.go.jp/
