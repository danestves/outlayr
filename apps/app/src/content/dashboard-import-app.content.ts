import { t } from "intlayer";
import type { Dictionary } from "intlayer";

interface LocaleOverrides {
    it: string;
    nl: string;
    ja: string;
    ko: string;
    "es-ES"?: string;
    "pt-PT"?: string;
}
interface TextContent extends LocaleOverrides {
    en: string;
    de: string;
    es: string;
    fr: string;
    pt: string;
}

const text = (en: string, de: string, es: string, fr: string, pt: string, overrides: LocaleOverrides) => {
    const { it, nl, ja, ko } = overrides;
    const content: TextContent = { en, de, es, fr, pt, it, nl, ja, ko };
    if (overrides["es-ES"] !== undefined) {
        content["es-ES"] = overrides["es-ES"];
    }
    if (overrides["pt-PT"] !== undefined) {
        content["pt-PT"] = overrides["pt-PT"];
    }
    return t(content);
};

const dashboardImportApp = {
    content: {
        accounts: {
            asCard: text(
                "A new card or loan",
                "Eine neue Karte oder ein neuer Kredit",
                "Una tarjeta o préstamo nuevo",
                "Une nouvelle carte ou un prêt",
                "Um cartão ou empréstimo novo",
                {
                    it: "Una nuova carta o un prestito",
                    nl: "Een nieuwe kaart of lening",
                    ja: "新しいカードまたはローン",
                    ko: "새 카드 또는 대출",
                }
            ),
            asNew: text("A new account", "Ein neues Konto", "Una cuenta nueva", "Un nouveau compte", "Uma conta nova", {
                it: "Un nuovo conto",
                nl: "Een nieuwe rekening",
                ja: "新しい口座",
                ko: "새 계좌",
            }),
            already: text(
                "Already in Outlayr",
                "Schon in Outlayr",
                "Ya en Outlayr",
                "Déjà dans Outlayr",
                "Já no Outlayr",
                { it: "Già in Outlayr", nl: "Al in Outlayr", ja: "Outlayrに登録済み", ko: "이미 Outlayr에 있음" }
            ),
            balance: text("Balance", "Kontostand", "Saldo", "Solde", "Saldo", {
                it: "Saldo",
                nl: "Saldo",
                ja: "残高",
                ko: "잔액",
            }),
            bring: text("Bring it in as", "Importieren als", "Traer como", "Importer comme", "Trazer como", {
                it: "Importa come",
                nl: "Importeren als",
                ja: "取り込み方",
                ko: "가져올 방식",
            }),
            entries: text("Entries", "Einträge", "Movimientos", "Opérations", "Lançamentos", {
                "pt-PT": "Registos",
                it: "Movimenti",
                nl: "Transacties",
                ja: "記録",
                ko: "기록",
            }),
            goesTo: text("Goes to", "Geht nach", "Va a", "Va vers", "Vai para", {
                it: "Va a",
                nl: "Gaat naar",
                ja: "振り分け先",
                ko: "들어갈 곳",
            }),
            groupDeleted: text(
                "Deleted in {app}",
                "In {app} gelöscht",
                "Eliminadas en {app}",
                "Supprimés dans {app}",
                "Excluídas no {app}",
                {
                    "pt-PT": "Eliminadas no {app}",
                    it: "Eliminati in {app}",
                    nl: "Verwijderd in {app}",
                    ja: "{app}で削除済み",
                    ko: "{app}에서 삭제됨",
                }
            ),
            groupHidden: text(
                "Hidden in {app}",
                "In {app} ausgeblendet",
                "Ocultas en {app}",
                "Masqués dans {app}",
                "Ocultas no {app}",
                {
                    it: "Nascosti in {app}",
                    nl: "Verborgen in {app}",
                    ja: "{app}で非表示",
                    ko: "{app}에서 숨김",
                }
            ),
            groupOpen: text(
                "Open in {app}",
                "In {app} offen",
                "Abiertas en {app}",
                "Ouverts dans {app}",
                "Abertas no {app}",
                {
                    it: "Aperti in {app}",
                    nl: "Open in {app}",
                    ja: "{app}で表示中",
                    ko: "{app}에서 표시 중",
                }
            ),
            inMm: text("In {app}", "In {app}", "En {app}", "Dans {app}", "No {app}", {
                it: "In {app}",
                nl: "In {app}",
                ja: "{app}内",
                ko: "{app} 안",
            }),
            into: text("Into {name}", "In {name}", "En {name}", "Vers {name}", "Em {name}", {
                it: "In {name}",
                nl: "Naar {name}",
                ja: "{name}に取り込む",
                ko: "{name}(으)로",
            }),
            join: text(
                "Or join another account",
                "Oder mit einem anderen Konto zusammenführen",
                "O unir a otra cuenta",
                "Ou fusionner avec un autre compte",
                "Ou juntar a outra conta",
                {
                    it: "Oppure unisci a un altro conto",
                    nl: "Of voeg samen met een andere rekening",
                    ja: "または別の口座に統合",
                    ko: "또는 다른 계좌에 합치기",
                }
            ),
            leave: text("Leave it out", "Weglassen", "Dejarla fuera", "Ne pas l'importer", "Deixar de fora", {
                it: "Escludilo",
                nl: "Laat het weg",
                ja: "除外する",
                ko: "제외하기",
            }),
            left: text("Left out", "Weggelassen", "Fuera", "Exclu", "Fora", {
                it: "Esclusi",
                nl: "Weggelaten",
                ja: "除外",
                ko: "제외됨",
            }),
            newCard: text(
                "New card or loan",
                "Neue Karte oder neuer Kredit",
                "Tarjeta o préstamo nuevo",
                "Nouvelle carte ou prêt",
                "Cartão ou empréstimo novo",
                {
                    it: "Nuova carta o prestito",
                    nl: "Nieuwe kaart of lening",
                    ja: "新しいカードまたはローン",
                    ko: "새 카드 또는 대출",
                }
            ),
            newAccount: text("New", "Neu", "Nueva", "Nouveau", "Nova", {
                it: "Nuovo",
                nl: "Nieuw",
                ja: "新規",
                ko: "새 항목",
            }),
            noAccount: text("No account", "Kein Konto", "Sin cuenta", "Sans compte", "Sem conta", {
                it: "Nessun conto",
                nl: "Geen rekening",
                ja: "口座なし",
                ko: "계좌 없음",
            }),
            note: text(
                "Each balance is checked against {app} once the import is done.",
                "Jeder Kontostand wird mit {app} abgeglichen, sobald der Import fertig ist.",
                "Cada saldo se compara con {app} cuando termina la importación.",
                "Chaque solde est comparé à {app} une fois l'import terminé.",
                "Cada saldo é conferido com {app} quando a importação termina.",
                {
                    it: "Ogni saldo viene confrontato con {app} al termine dell'importazione.",
                    nl: "Elk saldo wordt na de import vergeleken met {app}.",
                    ja: "インポートが終わると、各残高を{app}と照合します。",
                    ko: "가져오기가 끝나면 각 잔액을 {app}와 대조해요.",
                }
            ),
            noteTuCaja: text(
                "Each account lands in the currency you choose.",
                "Jedes Konto landet in der Währung, die du wählst.",
                "Cada cuenta entra con la moneda que elijas.",
                "Chaque compte arrive dans la devise que vous choisissez.",
                "Cada conta entra na moeda que você escolher.",
                {
                    it: "Ogni conto arriva nella valuta che scegli.",
                    nl: "Elke rekening komt binnen in de valuta die je kiest.",
                    ja: "各口座は選んだ通貨で取り込まれます。",
                    ko: "각 계좌는 선택한 통화로 들어와요.",
                }
            ),
            chooseDestination: text(
                "Choose destination",
                "Ziel wählen",
                "Elegir destino",
                "Choisir la destination",
                "Escolher destino",
                {
                    it: "Scegli destinazione",
                    nl: "Kies bestemming",
                    ja: "振り分け先を選ぶ",
                    ko: "들어갈 곳 선택",
                }
            ),
            currency: {
                COP: text(
                    "Colombian pesos",
                    "Kolumbianische Pesos",
                    "Pesos colombianos",
                    "Pesos colombiens",
                    "Pesos colombianos",
                    {
                        it: "Pesos colombiani",
                        nl: "Colombiaanse pesos",
                        ja: "コロンビアペソ",
                        ko: "콜롬비아 페소",
                    }
                ),
                EUR: text("Euros", "Euro", "Euros", "Euros", "Euros", {
                    it: "Euro",
                    nl: "Euro",
                    ja: "ユーロ",
                    ko: "유로",
                }),
                USD: text("Dollars", "Dollar", "Dólares", "Dollars", "Dólares", {
                    it: "Dollari",
                    nl: "Dollar",
                    ja: "ドル",
                    ko: "달러",
                }),
                VES: text("Bolívares", "Bolívares", "Bolívares", "Bolívares", "Bolívares", {
                    it: "Bolívar",
                    nl: "Bolívar",
                    ja: "ボリバル",
                    ko: "볼리바르",
                }),
            },
            newIn: text("New account in", "Neues Konto in", "Cuenta nueva en", "Nouveau compte en", "Conta nova em", {
                it: "Nuovo conto in",
                nl: "Nieuwe rekening in",
                ja: "新しい口座の通貨",
                ko: "새 계좌 통화",
            }),
            other: text("Other", "Andere Option", "Otra opción", "Autre option", "Outra opção", {
                it: "Altra opzione",
                nl: "Andere optie",
                ja: "その他",
                ko: "기타",
            }),
            orphan: text(
                "Their accounts were deleted",
                "Ihre Konten wurden gelöscht",
                "Sus cuentas fueron eliminadas",
                "Leurs comptes ont été supprimés",
                "As contas deles foram excluídas",
                {
                    "pt-PT": "As contas deles foram eliminadas",
                    it: "I loro conti sono stati eliminati",
                    nl: "Hun rekeningen zijn verwijderd",
                    ja: "口座が削除されています",
                    ko: "계좌가 삭제됐어요",
                }
            ),
            title: text("Accounts", "Konten", "Cuentas", "Comptes", "Contas", {
                it: "Conti",
                nl: "Rekeningen",
                ja: "口座",
                ko: "계좌",
            }),
        },
        balances: {
            account: text("Account", "Konto", "Cuenta", "Compte", "Conta", {
                it: "Conto",
                nl: "Rekening",
                ja: "口座",
                ko: "계좌",
            }),
            adds: text(
                "Entries add up to",
                "Einträge ergeben",
                "Los movimientos suman",
                "Les opérations totalisent",
                "Os lançamentos somam",
                {
                    "pt-PT": "Os registos somam",
                    it: "I movimenti sommano a",
                    nl: "Transacties tellen op tot",
                    ja: "記録の合計",
                    ko: "기록 합계",
                }
            ),
            match: text("Match", "Stimmt", "Igualar", "Aligner", "Igualar", {
                it: "Corrisponde",
                nl: "Klopt",
                ja: "一致",
                ko: "일치",
            }),
            note: text(
                "Each balance is checked again once the import is done.",
                "Jeder Kontostand wird noch einmal geprüft, sobald der Import fertig ist.",
                "Cada saldo se vuelve a comprobar cuando termina la importación.",
                "Chaque solde est revérifié une fois l'import terminé.",
                "Cada saldo é conferido de novo quando a importação termina.",
                {
                    it: "Ogni saldo viene ricontrollato al termine dell'importazione.",
                    nl: "Elk saldo wordt na de import opnieuw gecontroleerd.",
                    ja: "インポートが終わると、各残高をもう一度確認します。",
                    ko: "가져오기가 끝나면 각 잔액을 다시 확인해요.",
                }
            ),
            off: text("Off by", "Abweichung", "Diferencia", "Écart", "Diferença", {
                it: "Differenza",
                nl: "Verschil",
                ja: "差",
                ko: "차이",
            }),
            opens: text(
                "{name} opens at {opening}, so today it shows {shown}.",
                "{name} beginnt bei {opening}, deshalb zeigt es heute {shown}.",
                "{name} abre en {opening}, así que hoy muestra {shown}.",
                "{name} s'ouvre à {opening}, donc il affiche {shown} aujourd'hui.",
                "{name} abre em {opening}, então hoje mostra {shown}.",
                {
                    it: "{name} parte da {opening}, quindi oggi mostra {shown}.",
                    nl: "{name} begint op {opening}, dus vandaag staat er {shown}.",
                    ja: "{name}の初期残高は{opening}なので、今日は{shown}と表示されます。",
                    ko: "{name}의 초기 잔액은 {opening}이라서 오늘은 {shown}(으)로 보여요.",
                }
            ),
            opensZero: text(
                "{name} opens at zero, so today it shows {shown}.",
                "{name} beginnt bei null, deshalb zeigt es heute {shown}.",
                "{name} abre en cero, así que hoy muestra {shown}.",
                "{name} s'ouvre à zéro, donc il affiche {shown} aujourd'hui.",
                "{name} abre em zero, então hoje mostra {shown}.",
                {
                    it: "{name} parte da zero, quindi oggi mostra {shown}.",
                    nl: "{name} begint op nul, dus vandaag staat er {shown}.",
                    ja: "{name}の初期残高は0なので、今日は{shown}と表示されます。",
                    ko: "{name}의 초기 잔액은 0이라서 오늘은 {shown}(으)로 보여요.",
                }
            ),
            shows: text("{app} shows", "{app} zeigt", "{app} muestra", "{app} affiche", "O {app} mostra", {
                it: "{app} mostra",
                nl: "{app} toont",
                ja: "{app}の表示",
                ko: "{app} 표시",
            }),
            summary: text("{n} accounts", "{n} Konten", "{n} cuentas", "{n} comptes", "{n} contas", {
                it: "{n} conti",
                nl: "{n} rekeningen",
                ja: "{n}件の口座",
                ko: "계좌 {n}개",
            }),
            summaryOff: text("{n} off", "{n} weichen ab", "{n} con diferencia", "{n} avec écart", "{n} com diferença", {
                it: "{n} con differenze",
                nl: "{n} wijken af",
                ja: "{n}件が不一致",
                ko: "{n}개 불일치",
            }),
            title: text("Balances", "Kontostände", "Saldos", "Soldes des comptes", "Saldos", {
                it: "Saldi",
                nl: "Saldo's",
                ja: "残高",
                ko: "잔액",
            }),
        },
        bar: {
            back: text("Back", "Zurück", "Atrás", "Retour", "Voltar", {
                it: "Indietro",
                nl: "Terug",
                ja: "戻る",
                ko: "뒤로",
            }),
            cancel: text("Cancel", "Abbrechen", "Cancelar", "Annuler", "Cancelar", {
                it: "Annulla",
                nl: "Annuleren",
                ja: "キャンセル",
                ko: "취소",
            }),
            done: text("Done", "Fertig", "Listo", "Terminé", "Concluir", {
                "es-ES": "Hecho",
                it: "Fatto",
                nl: "Klaar",
                ja: "完了",
                ko: "완료",
            }),
            import: text(
                "Import {n} entries",
                "{n} Einträge importieren",
                "Importar {n} movimientos",
                "Importer {n} opérations",
                "Importar {n} lançamentos",
                {
                    "pt-PT": "Importar {n} registos",
                    it: "Importa {n} movimenti",
                    nl: "{n} transacties importeren",
                    ja: "{n}件の記録をインポート",
                    ko: "기록 {n}건 가져오기",
                }
            ),
            title: text("{app}", "{app}", "{app}", "{app}", "{app}", {
                it: "{app}",
                nl: "{app}",
                ja: "{app}",
                ko: "{app}",
            }),
        },
        budgets: {
            bring: text("Bring", "Importieren", "Traer", "Importer", "Trazer", {
                it: "Importa",
                nl: "Meenemen",
                ja: "取り込む",
                ko: "가져오기",
            }),
            category: text("Category", "Kategorie", "Categoría", "Catégorie", "Categoria", {
                it: "Categoria",
                nl: "Categorie",
                ja: "カテゴリ",
                ko: "카테고리",
            }),
            from: text("From", "Von", "Desde", "Depuis", "De", { it: "Da", nl: "Van", ja: "元", ko: "출처" }),
            fromLimits: text(
                "From {app} limits",
                "Aus den Limits von {app}",
                "De los límites de {app}",
                "Des limites de {app}",
                "Dos limites do {app}",
                {
                    it: "Dai limiti di {app}",
                    nl: "Uit de limieten van {app}",
                    ja: "{app}の上限から",
                    ko: "{app} 한도에서",
                }
            ),
            fromName: text("From {name}", "Von {name}", "Desde {name}", "Depuis {name}", "De {name}", {
                it: "Da {name}",
                nl: "Van {name}",
                ja: "{name}から",
                ko: "{name}에서",
            }),
            hint: text(
                "They start this month, so what you already spent in it counts.",
                "Sie beginnen diesen Monat, deshalb zählt, was du darin schon ausgegeben hast.",
                "Empiezan este mes, así que lo que ya gastaste cuenta.",
                "Ils démarrent ce mois-ci, donc ce que vous avez déjà dépensé compte.",
                "Começam neste mês, então o que você já gastou conta.",
                {
                    "pt-PT": "Começam neste mês, então o que já gastou conta.",
                    it: "Partono da questo mese, quindi conta quello che hai già speso.",
                    nl: "Ze beginnen deze maand, dus wat je er al in uitgaf telt mee.",
                    ja: "今月から始まるので、今月すでに使った分も含まれます。",
                    ko: "이번 달부터 시작하므로 이미 쓴 금액도 포함돼요.",
                }
            ),
            limit: text("Limit", "Limit", "Límite", "Limite", "Limite", {
                it: "Limite",
                nl: "Limiet",
                ja: "上限",
                ko: "한도",
            }),
            used: text("Spent", "Ausgegeben", "Gastado", "Dépensé", "Gasto", {
                it: "Speso",
                nl: "Uitgegeven",
                ja: "支出",
                ko: "지출",
            }),
            spent: text(
                "Spent in {month}",
                "Ausgegeben im {month}",
                "Gastado en {month}",
                "Dépensé en {month}",
                "Gasto em {month}",
                { it: "Speso a {month}", nl: "Uitgegeven in {month}", ja: "{month}の支出", ko: "{month} 지출" }
            ),
            title: text(
                "Monthly budgets",
                "Monatliche Budgets",
                "Presupuestos mensuales",
                "Budgets mensuels",
                "Orçamentos mensais",
                { it: "Budget mensili", nl: "Maandbudgetten", ja: "月ごとの予算", ko: "월별 예산" }
            ),
            total: text(
                "{n} budgets, {amount} a month",
                "{n} Budgets, {amount} im Monat",
                "{n} presupuestos, {amount} al mes",
                "{n} budgets, {amount} par mois",
                "{n} orçamentos, {amount} por mês",
                {
                    it: "{n} budget, {amount} al mese",
                    nl: "{n} budgetten, {amount} per maand",
                    ja: "予算{n}件、月{amount}",
                    ko: "예산 {n}개, 월 {amount}",
                }
            ),
        },
        categories: {
            count: text("{n} of {total}", "{n} von {total}", "{n} de {total}", "{n} sur {total}", "{n} de {total}", {
                it: "{n} di {total}",
                nl: "{n} van {total}",
                ja: "{n}/{total}",
                ko: "{total}개 중 {n}개",
            }),
            entries: text("Entries", "Einträge", "Movimientos", "Opérations", "Lançamentos", {
                "pt-PT": "Registos",
                it: "Movimenti",
                nl: "Transacties",
                ja: "記録",
                ko: "기록",
            }),
            expenses: text("Expenses", "Ausgaben", "Gastos", "Dépenses", "Despesas", {
                it: "Spese",
                nl: "Uitgaven",
                ja: "支出",
                ko: "지출",
            }),
            goesTo: text("Goes to", "Geht nach", "Va a", "Va vers", "Vai para", {
                it: "Va a",
                nl: "Gaat naar",
                ja: "振り分け先",
                ko: "들어갈 곳",
            }),
            how: text("How", "Wie", "Cómo", "Comment", "Como", { it: "Come", nl: "Hoe", ja: "方法", ko: "방법" }),
            inParent: text("In {parent}", "In {parent}", "En {parent}", "Dans {parent}", "Em {parent}", {
                it: "In {parent}",
                nl: "In {parent}",
                ja: "{parent}内",
                ko: "{parent} 안",
            }),
            income: text("Income", "Einnahmen", "Ingresos", "Revenus", "Receitas", {
                it: "Entrate",
                nl: "Inkomsten",
                ja: "収入",
                ko: "수입",
            }),
            inMm: text("In {app}", "In {app}", "En {app}", "Dans {app}", "No {app}", {
                it: "In {app}",
                nl: "In {app}",
                ja: "{app}内",
                ko: "{app} 안",
            }),
            left: text("Left out", "Weggelassen", "Fuera", "Exclue", "Fora", {
                it: "Esclusi",
                nl: "Weggelaten",
                ja: "除外",
                ko: "제외됨",
            }),
            leave: text("Leave it out", "Weglassen", "Dejarla fuera", "Ne pas l'importer", "Deixar de fora", {
                it: "Escludilo",
                nl: "Laat het weg",
                ja: "除外する",
                ko: "제외하기",
            }),
            matched: text("Matched", "Zugeordnet", "Emparejada", "Associée", "Associada", {
                it: "Abbinati",
                nl: "Gekoppeld",
                ja: "一致",
                ko: "일치",
            }),
            mine: text("Mine", "Meine", "Las mías", "Les miennes", "As minhas", {
                it: "Mie",
                nl: "Mijn",
                ja: "自分の",
                ko: "내 것",
            }),
            newCategory: text(
                "New category",
                "Neue Kategorie",
                "Categoría nueva",
                "Nouvelle catégorie",
                "Categoria nova",
                { it: "Nuova categoria", nl: "Nieuwe categorie", ja: "新しいカテゴリ", ko: "새 카테고리" }
            ),
            newTag: text("New", "Neu", "Nueva", "Nouvelle", "Nova", {
                it: "Nuovo",
                nl: "Nieuw",
                ja: "新規",
                ko: "새 항목",
            }),
            noEntries: text("No entries", "Keine Einträge", "Sin movimientos", "Aucune opération", "Sem lançamentos", {
                "pt-PT": "Sem registos",
                it: "Nessun movimento",
                nl: "Geen transacties",
                ja: "記録なし",
                ko: "기록 없음",
            }),
            note: text(
                "Each one is matched to one of Outlayr's by meaning and keeps its name, unless several land on the same one.",
                "Jede wird nach Bedeutung einer Kategorie von Outlayr zugeordnet und behält ihren Namen, es sei denn, mehrere landen in derselben.",
                "Cada una se empareja con una de Outlayr por significado y conserva su nombre, salvo que varias caigan en la misma.",
                "Chacune est associée à une catégorie d'Outlayr selon son sens et garde son nom, sauf si plusieurs tombent sur la même.",
                "Cada uma é associada a uma do Outlayr pelo significado e mantém o nome, a menos que várias caiam na mesma.",
                {
                    it: "Ognuna viene abbinata a una di Outlayr in base al significato e mantiene il suo nome, a meno che più categorie finiscano nella stessa.",
                    nl: "Elke categorie wordt op betekenis gekoppeld aan een van Outlayr en houdt haar naam, tenzij er meerdere op dezelfde uitkomen.",
                    ja: "それぞれ意味でOutlayrのカテゴリに対応づけ、名前はそのまま使います。複数が同じカテゴリになる場合は除きます。",
                    ko: "각 항목은 의미에 따라 Outlayr 카테고리와 연결되고 이름은 그대로 유지돼요. 여러 개가 같은 곳에 연결되면 예외예요.",
                }
            ),
            other: text(
                "Or another category",
                "Oder eine andere Kategorie",
                "O en otra categoría",
                "Ou une autre catégorie",
                "Ou em outra categoria",
                {
                    it: "Oppure un'altra categoria",
                    nl: "Of een andere categorie",
                    ja: "または別のカテゴリ",
                    ko: "또는 다른 카테고리",
                }
            ),
            outlayrs: text("Outlayr's", "Von Outlayr", "Las de Outlayr", "Celles d'Outlayr", "As do Outlayr", {
                it: "Di Outlayr",
                nl: "Van Outlayr",
                ja: "Outlayr",
                ko: "Outlayr",
            }),
            putIn: text("Put it in", "Ablegen in", "Poner en", "Placer dans", "Colocar em", {
                it: "Mettila in",
                nl: "Zet het in",
                ja: "入れる先",
                ko: "넣을 곳",
            }),
            title: text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                it: "Categorie",
                nl: "Categorieën",
                ja: "カテゴリ",
                ko: "카테고리",
            }),
            under: text(
                "Under {parent}",
                "Unter {parent}",
                "Dentro de {parent}",
                "Sous {parent}",
                "Dentro de {parent}",
                { it: "Sotto {parent}", nl: "Onder {parent}", ja: "{parent}の下", ko: "{parent} 아래" }
            ),
            use: text(
                "Use categories",
                "Kategorien verwenden",
                "Usar categorías",
                "Utiliser les catégories",
                "Usar categorias",
                { it: "Usa le categorie", nl: "Categorieën gebruiken", ja: "カテゴリを使う", ko: "카테고리 사용" }
            ),
        },
        done: {
            accounts: text("Accounts", "Konten", "Cuentas", "Comptes", "Contas", {
                it: "Conti",
                nl: "Rekeningen",
                ja: "口座",
                ko: "계좌",
            }),
            account: text("Account", "Konto", "Cuenta", "Compte", "Conta", {
                it: "Conto",
                nl: "Rekening",
                ja: "口座",
                ko: "계좌",
            }),
            adjusted: text(
                "Opening balance adjusted",
                "Anfangssaldo angepasst",
                "Saldo inicial ajustado",
                "Solde d'ouverture ajusté",
                "Saldo inicial ajustado",
                {
                    it: "Saldo iniziale rettificato",
                    nl: "Beginsaldo aangepast",
                    ja: "初期残高を調整済み",
                    ko: "초기 잔액 조정됨",
                }
            ),
            balancesAll: text(
                "Balances, all {n} match",
                "Kontostände, alle {n} stimmen",
                "Saldos, los {n} coinciden",
                "Soldes, les {n} concordent",
                "Saldos, os {n} batem",
                {
                    it: "Saldi, tutti e {n} corrispondono",
                    nl: "Saldo's, alle {n} kloppen",
                    ja: "残高、{n}件すべて一致",
                    ko: "잔액, {n}개 모두 일치",
                }
            ),
            balancesSome: text(
                "Balances, {n} of {total} match",
                "Kontostände, {n} von {total} stimmen",
                "Saldos, {n} de {total} coinciden",
                "Soldes, {n} sur {total} concordent",
                "Saldos, {n} de {total} batem",
                {
                    it: "Saldi, {n} su {total} corrispondono",
                    nl: "Saldo's, {n} van {total} kloppen",
                    ja: "残高、{total}件中{n}件が一致",
                    ko: "잔액, {total}개 중 {n}개 일치",
                }
            ),
            budgets: text("Budgets", "Budgets", "Presupuestos", "Budgets", "Orçamentos", {
                it: "Budget",
                nl: "Budgetten",
                ja: "予算",
                ko: "예산",
            }),
            categories: text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                it: "Categorie",
                nl: "Categorieën",
                ja: "カテゴリ",
                ko: "카테고리",
            }),
            entries: text("Entries", "Einträge", "Movimientos", "Opérations", "Lançamentos", {
                "pt-PT": "Registos",
                it: "Movimenti",
                nl: "Transacties",
                ja: "記録",
                ko: "기록",
            }),
            inOutlayr: text("In Outlayr", "In Outlayr", "En Outlayr", "Dans Outlayr", "No Outlayr", {
                it: "In Outlayr",
                nl: "In Outlayr",
                ja: "Outlayr内",
                ko: "Outlayr에 있음",
            }),
            matchesMm: text(
                "Matches {app}",
                "Stimmt mit {app} überein",
                "Coincide con {app}",
                "Concorde avec {app}",
                "Bate com {app}",
                {
                    it: "Corrisponde a {app}",
                    nl: "Komt overeen met {app}",
                    ja: "{app}と一致",
                    ko: "{app}와 일치",
                }
            ),
            movedIn: text(
                "Moved in, {day}",
                "Übernommen, {day}",
                "Importado el {day}",
                "Importé le {day}",
                "Importado em {day}",
                { it: "Importato, {day}", nl: "Overgezet, {day}", ja: "移行済み、{day}", ko: "옮김, {day}" }
            ),
            noCheck: text(
                "{app} kept no balances to check.",
                "{app} hat keine Kontostände zum Prüfen gespeichert.",
                "{app} no guardó saldos para comprobar.",
                "{app} n'a gardé aucun solde à vérifier.",
                "O {app} não guardou saldos para conferir.",
                {
                    it: "{app} non aveva saldi da controllare.",
                    nl: "{app} had geen saldo's om te controleren.",
                    ja: "{app}には確認できる残高がありませんでした。",
                    ko: "확인할 {app} 잔액이 없었어요.",
                }
            ),
            openTransactions: text(
                "Open transactions",
                "Einträge öffnen",
                "Abrir movimientos",
                "Ouvrir les opérations",
                "Abrir lançamentos",
                {
                    "pt-PT": "Abrir registos",
                    it: "Apri i movimenti",
                    nl: "Transacties openen",
                    ja: "記録を開く",
                    ko: "기록 열기",
                }
            ),
            shows: text("{app} shows", "{app} zeigt", "{app} muestra", "{app} affiche", "O {app} mostra", {
                it: "{app} mostra",
                nl: "{app} toont",
                ja: "{app}の表示",
                ko: "{app} 표시",
            }),
            undo: text(
                "Undo import",
                "Import rückgängig machen",
                "Deshacer importación",
                "Annuler l'import",
                "Desfazer importação",
                {
                    it: "Annulla importazione",
                    nl: "Import ongedaan maken",
                    ja: "インポートを取り消す",
                    ko: "가져오기 취소",
                }
            ),
            undoBody: text(
                "{n} entries from {day}. Removes everything this import added. What you logged since stays.",
                "{n} Einträge vom {day}. Entfernt alles, was dieser Import hinzugefügt hat. Was du seitdem erfasst hast, bleibt.",
                "{n} movimientos del {day}. Quita todo lo que agregó esta importación. Lo que registraste después se queda.",
                "{n} opérations du {day}. Supprime tout ce que cet import a ajouté. Ce que vous avez saisi depuis reste.",
                "{n} lançamentos de {day}. Remove tudo o que esta importação adicionou. O que você registrou depois fica.",
                {
                    "es-ES":
                        "{n} movimientos del {day}. Quita todo lo que añadió esta importación. Lo que registraste después se queda.",
                    "pt-PT":
                        "{n} registos de {day}. Remove tudo o que esta importação adicionou. O que registou depois fica.",
                    it: "{n} movimenti dal {day}. Rimuove tutto ciò che questa importazione ha aggiunto. Quello che hai registrato dopo resta.",
                    nl: "{n} transacties vanaf {day}. Haalt alles weg wat deze import heeft toegevoegd. Wat je sindsdien hebt vastgelegd blijft.",
                    ja: "{day}からの記録{n}件。このインポートで追加した記録をすべて削除します。その後に記録したものは残ります。",
                    ko: "{day}부터의 기록 {n}건. 이번 가져오기로 추가된 기록을 모두 지워요. 그 뒤에 기록한 내용은 그대로 남아요.",
                }
            ),
            undoConfirm: text(
                "Undo the {app} import?",
                "Den {app}-Import rückgängig machen?",
                "¿Deshacer la importación de {app}?",
                "Annuler l'import {app} ?",
                "Desfazer a importação do {app}?",
                {
                    it: "Annullare l'importazione da {app}?",
                    nl: "De import van {app} ongedaan maken?",
                    ja: "{app}のインポートを取り消しますか？",
                    ko: "{app} 가져오기를 취소할까요?",
                }
            ),
            undoFailed: text(
                "Couldn't undo the import. Try again.",
                "Der Import konnte nicht rückgängig gemacht werden. Versuch es noch mal.",
                "No se pudo deshacer la importación. Inténtalo de nuevo.",
                "Impossible d'annuler l'import. Réessayez.",
                "Não foi possível desfazer a importação. Tente de novo.",
                {
                    it: "Non siamo riusciti ad annullare l'importazione. Riprova.",
                    nl: "De import kon niet ongedaan worden gemaakt. Probeer het opnieuw.",
                    ja: "インポートを取り消せませんでした。もう一度お試しください。",
                    ko: "가져오기를 취소하지 못했어요. 다시 시도해 주세요.",
                }
            ),
            undoTitle: text(
                "Undo {app} import",
                "{app}-Import rückgängig machen",
                "Deshacer importación de {app}",
                "Annuler l'import {app}",
                "Desfazer importação do {app}",
                {
                    it: "Annulla importazione da {app}",
                    nl: "Import van {app} ongedaan maken",
                    ja: "{app}のインポートを取り消す",
                    ko: "{app} 가져오기 취소",
                }
            ),
            undone: text(
                "Import undone",
                "Import rückgängig gemacht",
                "Importación deshecha",
                "Import annulé",
                "Importação desfeita",
                {
                    it: "Importazione annullata",
                    nl: "Import ongedaan gemaakt",
                    ja: "インポートを取り消しました",
                    ko: "가져오기를 취소했어요",
                }
            ),
        },
        failed: {
            retry: text("Try again", "Versuch es noch mal", "Intentar de nuevo", "Réessayer", "Tentar de novo", {
                it: "Riprova",
                nl: "Opnieuw proberen",
                ja: "再試行",
                ko: "다시 시도",
            }),
        },
        importing: {
            accounts: text("Accounts", "Konten", "Cuentas", "Comptes", "Contas", {
                it: "Conti",
                nl: "Rekeningen",
                ja: "口座",
                ko: "계좌",
            }),
            balance: text(
                "Balance check",
                "Kontostandprüfung",
                "Comprobación de saldos",
                "Vérification des soldes",
                "Conferência de saldos",
                { it: "Controllo del saldo", nl: "Saldocontrole", ja: "残高チェック", ko: "잔액 확인" }
            ),
            body: text(
                "Writing {n} entries. Keep this tab open.",
                "{n} Einträge werden geschrieben. Lass diesen Tab offen.",
                "Escribiendo {n} movimientos. Mantén esta pestaña abierta.",
                "Écriture de {n} opérations. Gardez cet onglet ouvert.",
                "Gravando {n} lançamentos. Mantenha esta aba aberta.",
                {
                    "pt-PT": "A gravar {n} registos. Mantenha esta aba aberta.",
                    it: "Scrittura di {n} movimenti. Tieni aperta questa scheda.",
                    nl: "{n} transacties schrijven. Laat dit tabblad open.",
                    ja: "{n}件の記録を書き込み中です。このタブを開いたままにしてください。",
                    ko: "기록 {n}건을 저장하는 중이에요. 이 탭을 열어 두세요.",
                }
            ),
            budgets: text(
                "Monthly budgets",
                "Monatliche Budgets",
                "Presupuestos mensuales",
                "Budgets mensuels",
                "Orçamentos mensais",
                { it: "Budget mensili", nl: "Maandbudgetten", ja: "月ごとの予算", ko: "월별 예산" }
            ),
            categories: text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                it: "Categorie",
                nl: "Categorieën",
                ja: "カテゴリ",
                ko: "카테고리",
            }),
            entries: text("Entries", "Einträge", "Movimientos", "Opérations", "Lançamentos", {
                "pt-PT": "Registos",
                it: "Movimenti",
                nl: "Transacties",
                ja: "記録",
                ko: "기록",
            }),
            heading: text("Importing", "Import läuft", "Importando", "Import en cours", "Importando", {
                "pt-PT": "A importar",
                it: "Importazione",
                nl: "Importeren",
                ja: "インポート中",
                ko: "가져오는 중",
            }),
            steps: text("Steps", "Schritte", "Pasos", "Étapes", "Etapas", {
                it: "Passaggi",
                nl: "Stappen",
                ja: "手順",
                ko: "단계",
            }),
            title: text("Importing…", "Import läuft…", "Importando…", "Import en cours…", "Importando…", {
                "pt-PT": "A importar…",
                it: "Importazione…",
                nl: "Importeren…",
                ja: "インポート中…",
                ko: "가져오는 중…",
            }),
            writing: text("Writing", "Schreiben", "Escribiendo", "Écriture", "Gravando", {
                "pt-PT": "A gravar",
                it: "Scrittura",
                nl: "Schrijven",
                ja: "書き込み中",
                ko: "저장 중",
            }),
        },
        intro: {
            bluecoins: {
                choose: text(
                    "Choose the file",
                    "Datei auswählen",
                    "Elegir el archivo",
                    "Choisir le fichier",
                    "Escolher o arquivo",
                    {
                        "pt-PT": "Escolher o ficheiro",
                        it: "Scegli il file",
                        nl: "Kies het bestand",
                        ja: "ファイルを選ぶ",
                        ko: "파일 선택",
                    }
                ),
                drop: text(
                    "Drop the backup here",
                    "Lege die Sicherung hier ab",
                    "Suelta la copia aquí",
                    "Déposez la sauvegarde ici",
                    "Solte a cópia aqui",
                    {
                        it: "Trascina qui il backup",
                        nl: "Zet de back-up hier neer",
                        ja: "バックアップをここにドロップ",
                        ko: "백업을 여기에 놓으세요",
                    }
                ),
                fileHint: text(
                    "The file starts with Bluecoins and ends in .fydb",
                    "Die Datei beginnt mit Bluecoins und endet auf .fydb",
                    "El archivo empieza con Bluecoins y termina en .fydb",
                    "Le fichier commence par Bluecoins et se termine par .fydb",
                    "O arquivo começa com Bluecoins e termina em .fydb",
                    {
                        "es-ES": "El archivo empieza con Bluecoins y termina en .fydb",
                        it: "Il file inizia con Bluecoins e termina in .fydb",
                        nl: "Het bestand begint met Bluecoins en eindigt op .fydb",
                        ja: "ファイル名はBluecoinsで始まり、.fydbで終わります",
                        ko: "파일 이름은 Bluecoins로 시작하고 .fydb로 끝나요",
                    }
                ),
                steps: [
                    text(
                        "In Bluecoins, open Settings › Data Management › Phone Storage.",
                        "In Bluecoins, öffne Einstellungen › Datenmanagement › Telefonspeicher.",
                        "En Bluecoins, abre Ajustes › Gestión de datos › Almacenamiento del teléfono.",
                        "Dans Bluecoins, ouvrez Paramètres › Gestion des données › Stockage du téléphone.",
                        "No Bluecoins, abra Configurações › Gestão de Dados › Armazenamento do Telefone.",
                        {
                            "es-ES": "En Bluecoins, abre Ajustes › Gestión de datos › Almacenamiento del teléfono.",
                            it: "In Bluecoins, apri Impostazioni › Gestione dati › Memoria del telefono.",
                            nl: "Open in Bluecoins Instellingen › Gegevensbeheer › Telefoonopslag.",
                            ja: "Bluecoinsで設定 › データ管理 › 端末ストレージを開きます。",
                            ko: "Bluecoins에서 설정 › 데이터 관리 › 휴대폰 저장 공간을 엽니다.",
                        }
                    ),
                    text(
                        "Back up your data to the phone.",
                        "Sichere deine Daten auf dem Telefon.",
                        "Haz una copia de seguridad en el teléfono.",
                        "Sauvegardez vos données sur le téléphone.",
                        "Faça uma cópia de segurança no telefone.",
                        {
                            "es-ES": "Haz una copia de seguridad en el teléfono.",
                            it: "Salva i tuoi dati sul telefono.",
                            nl: "Maak een back-up van je gegevens op de telefoon.",
                            ja: "データを端末にバックアップします。",
                            ko: "데이터를 휴대폰에 백업합니다.",
                        }
                    ),
                    text(
                        "Choose the backup below. Bluecoins saves it in Downloads › Bluecoins.",
                        "Wähle unten die Sicherung. Bluecoins legt sie in Downloads › Bluecoins ab.",
                        "Elige la copia abajo. Bluecoins la guarda en Downloads › Bluecoins.",
                        "Choisissez la sauvegarde ci-dessous. Bluecoins l'enregistre dans Downloads › Bluecoins.",
                        "Escolha a cópia abaixo. O Bluecoins a guarda em Downloads › Bluecoins.",
                        {
                            "es-ES": "Elige la copia abajo. Bluecoins la guarda en Downloads › Bluecoins.",
                            it: "Scegli il backup qui sotto. Bluecoins lo salva in Downloads › Bluecoins.",
                            nl: "Kies hieronder de back-up. Bluecoins bewaart hem in Downloads › Bluecoins.",
                            ja: "下のバックアップを選びます。BluecoinsはDownloads › Bluecoinsに保存します。",
                            ko: "아래에서 백업을 선택하세요. Bluecoins는 Downloads › Bluecoins에 저장합니다.",
                        }
                    ),
                ],
                items: [
                    text(
                        "Entries and transfers",
                        "Einträge und Umbuchungen",
                        "Movimientos y transferencias",
                        "Opérations et virements",
                        "Lançamentos e transferências",
                        {
                            "pt-PT": "Registos e transferências",
                            it: "Movimenti e trasferimenti",
                            nl: "Transacties en overboekingen",
                            ja: "記録と振替",
                            ko: "기록과 이체",
                        }
                    ),
                    text(
                        "Accounts and balances",
                        "Konten und Kontostände",
                        "Cuentas y saldos",
                        "Comptes et soldes",
                        "Contas e saldos",
                        { it: "Conti e saldi", nl: "Rekeningen en saldo's", ja: "口座と残高", ko: "계좌와 잔액" }
                    ),
                    text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                        it: "Categorie",
                        nl: "Categorieën",
                        ja: "カテゴリ",
                        ko: "카테고리",
                    }),
                    text(
                        "Currencies and rates",
                        "Währungen und Kurse",
                        "Monedas y tasas",
                        "Devises et taux",
                        "Moedas e taxas",
                        {
                            "es-ES": "Monedas y Tipos de cambio",
                            it: "Valute e tassi",
                            nl: "Valuta en koersen",
                            ja: "通貨とレート",
                            ko: "통화와 환율",
                        }
                    ),
                ],
                title: text(
                    "Back up Bluecoins first",
                    "Sichere zuerst Bluecoins",
                    "Primero haz una copia de Bluecoins",
                    "Sauvegardez d'abord Bluecoins",
                    "Faça um backup do Bluecoins primeiro",
                    {
                        "es-ES": "Primero haz una copia de Bluecoins",
                        it: "Fai prima un backup di Bluecoins",
                        nl: "Maak eerst een back-up van Bluecoins",
                        ja: "まずBluecoinsをバックアップ",
                        ko: "먼저 Bluecoins 백업하기",
                    }
                ),
            },
            moneyPro: {
                choose: text(
                    "Choose the file",
                    "Datei auswählen",
                    "Elegir el archivo",
                    "Choisir le fichier",
                    "Escolher o arquivo",
                    {
                        "pt-PT": "Escolher o ficheiro",
                        it: "Scegli il file",
                        nl: "Kies het bestand",
                        ja: "ファイルを選ぶ",
                        ko: "파일 선택",
                    }
                ),
                drop: text(
                    "Drop the report here",
                    "Lege den Bericht hier ab",
                    "Suelta el reporte aquí",
                    "Déposez le rapport ici",
                    "Solte o relatório aqui",
                    {
                        it: "Trascina qui il report",
                        nl: "Zet het rapport hier neer",
                        ja: "レポートをここにドロップ",
                        ko: "보고서를 여기에 놓으세요",
                    }
                ),
                fileHint: text(
                    "The Transactions report, saved as a PDF",
                    "Der Transaktionsbericht, gespeichert als PDF",
                    "El reporte de transacciones, guardado en PDF",
                    "Le rapport des transactions, enregistré en PDF",
                    "O relatório de transações, salvo em PDF",
                    {
                        it: "Il report delle transazioni, salvato in PDF",
                        nl: "Het transactierapport, opgeslagen als pdf",
                        ja: "取引レポートをPDFで保存したもの",
                        ko: "PDF로 저장한 거래 보고서",
                    }
                ),
                steps: [
                    text(
                        "In Money Pro, open Reports and choose Transactions.",
                        "Öffne in Money Pro Berichte und wähle Transaktionen.",
                        "En Money Pro, abre Informes y elige Transacciones.",
                        "Dans Money Pro, ouvrez Rapports et choisissez Transactions.",
                        "No Money Pro, abra Relatórios e escolha Transações.",
                        {
                            it: "In Money Pro, apri Report e scegli Transazioni.",
                            nl: "Open in Money Pro Rapporten en kies Transacties.",
                            ja: "Money Proでレポートを開き、取引を選びます。",
                            ko: "Money Pro에서 보고서를 열고 거래를 선택하세요.",
                        }
                    ),
                    text(
                        "Pick every date and export it as a PDF.",
                        "Wähle alle Daten und exportiere sie als PDF.",
                        "Elige todas las fechas y expórtalo en PDF.",
                        "Choisissez toutes les dates et exportez-le en PDF.",
                        "Escolha todas as datas e exporte em PDF.",
                        {
                            it: "Scegli tutte le date ed esporta in PDF.",
                            nl: "Kies alle datums en exporteer als pdf.",
                            ja: "すべての日付を選び、PDFで書き出します。",
                            ko: "모든 날짜를 고르고 PDF로 내보내세요.",
                        }
                    ),
                    text(
                        "Save the file and choose it below.",
                        "Speichere die Datei und wähle sie unten aus.",
                        "Guarda el archivo y selecciónalo abajo.",
                        "Enregistrez le fichier et choisissez-le ci-dessous.",
                        "Salve o arquivo e escolha-o abaixo.",
                        {
                            it: "Salva il file e sceglilo qui sotto.",
                            nl: "Sla het bestand op en kies het hieronder.",
                            ja: "ファイルを保存し、下から選んでください。",
                            ko: "파일을 저장한 뒤 아래에서 선택하세요.",
                        }
                    ),
                ],
                items: [
                    text(
                        "Entries and transfers",
                        "Einträge und Umbuchungen",
                        "Movimientos y transferencias",
                        "Opérations et virements",
                        "Lançamentos e transferências",
                        {
                            "pt-PT": "Registos e transferências",
                            it: "Movimenti e trasferimenti",
                            nl: "Transacties en overboekingen",
                            ja: "記録と振替",
                            ko: "기록과 이체",
                        }
                    ),
                    text("Accounts", "Konten", "Cuentas", "Comptes", "Contas", {
                        it: "Conti",
                        nl: "Rekeningen",
                        ja: "口座",
                        ko: "계좌",
                    }),
                    text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                        it: "Categorie",
                        nl: "Categorieën",
                        ja: "カテゴリ",
                        ko: "카테고리",
                    }),
                    text("Currencies", "Währungen", "Monedas", "Devises", "Moedas", {
                        it: "Valute",
                        nl: "Valuta",
                        ja: "通貨",
                        ko: "통화",
                    }),
                ],
                title: text(
                    "Export your transactions first",
                    "Exportiere zuerst deine Transaktionen",
                    "Primero exporta tus transacciones",
                    "Exportez d'abord vos transactions",
                    "Primeiro exporte suas transações",
                    {
                        it: "Esporta prima le tue transazioni",
                        nl: "Exporteer eerst je transacties",
                        ja: "先に取引をエクスポートしてください",
                        ko: "먼저 거래 내역을 내보내세요",
                    }
                ),
            },
            tuCaja: {
                choose: text(
                    "Choose the file",
                    "Datei auswählen",
                    "Elegir el archivo",
                    "Choisir le fichier",
                    "Escolher o arquivo",
                    {
                        "pt-PT": "Escolher o ficheiro",
                        it: "Scegli il file",
                        nl: "Kies het bestand",
                        ja: "ファイルを選ぶ",
                        ko: "파일 선택",
                    }
                ),
                drop: text(
                    "Drop the export here",
                    "Lege den Export hier ab",
                    "Suelta la exportación aquí",
                    "Déposez l'export ici",
                    "Solte a exportação aqui",
                    {
                        it: "Trascina qui l'esportazione",
                        nl: "Zet de export hier neer",
                        ja: "エクスポートをここにドロップ",
                        ko: "내보낸 파일을 여기에 놓으세요",
                    }
                ),
                fileHint: text(
                    "The file starts with transacciones and ends in .xlsx",
                    "Die Datei beginnt mit transacciones und endet auf .xlsx",
                    "El archivo empieza con transacciones y termina en .xlsx",
                    "Le fichier commence par transacciones et se termine par .xlsx",
                    "O arquivo começa com transacciones e termina em .xlsx",
                    {
                        it: "Il file inizia con transacciones e termina in .xlsx",
                        nl: "Het bestand begint met transacciones en eindigt op .xlsx",
                        ja: "ファイル名はtransaccionesで始まり、.xlsxで終わります",
                        ko: "파일 이름이 transacciones로 시작하고 .xlsx로 끝나요",
                    }
                ),
                steps: [
                    text(
                        "In Tu Caja, open Export transactions.",
                        "Öffne in Tu Caja den Punkt Transaktionen exportieren.",
                        "En Tu Caja, abre Exportar transacciones.",
                        "Dans Tu Caja, ouvrez Export des transactions.",
                        "No Tu Caja, abra Exportar transações.",
                        {
                            it: "In Tu Caja, apri Esporta transazioni.",
                            nl: "Open in Tu Caja de optie Transacties exporteren.",
                            ja: "Tu Cajaで取引のエクスポートを開きます。",
                            ko: "Tu Caja에서 거래 내보내기를 여세요.",
                        }
                    ),
                    text(
                        "Pick every date and export it as Excel.",
                        "Wähle alle Daten und exportiere als Excel.",
                        "Elige todas las fechas y expórtalo en Excel.",
                        "Choisissez toutes les dates et exportez-le en Excel.",
                        "Escolha todas as datas e exporte em Excel.",
                        {
                            it: "Scegli tutte le date ed esporta in Excel.",
                            nl: "Kies alle datums en exporteer als Excel.",
                            ja: "すべての日付を選び、Excelで書き出します。",
                            ko: "모든 날짜를 고르고 Excel로 내보내세요.",
                        }
                    ),
                    text(
                        "Save the file and choose it below.",
                        "Speichere die Datei und wähle sie unten aus.",
                        "Guarda el archivo y selecciónalo abajo.",
                        "Enregistrez le fichier et choisissez-le ci-dessous.",
                        "Salve o arquivo e escolha-o abaixo.",
                        {
                            it: "Salva il file e sceglilo qui sotto.",
                            nl: "Sla het bestand op en kies het hieronder.",
                            ja: "ファイルを保存し、下から選んでください。",
                            ko: "파일을 저장한 뒤 아래에서 선택하세요.",
                        }
                    ),
                ],
                items: [
                    text(
                        "Entries and transfers",
                        "Einträge und Umbuchungen",
                        "Movimientos y transferencias",
                        "Opérations et virements",
                        "Lançamentos e transferências",
                        {
                            "pt-PT": "Registos e transferências",
                            it: "Movimenti e trasferimenti",
                            nl: "Transacties en overboekingen",
                            ja: "記録と振替",
                            ko: "기록과 이체",
                        }
                    ),
                    text("Accounts", "Konten", "Cuentas", "Comptes", "Contas", {
                        it: "Conti",
                        nl: "Rekeningen",
                        ja: "口座",
                        ko: "계좌",
                    }),
                    text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                        it: "Categorie",
                        nl: "Categorieën",
                        ja: "カテゴリ",
                        ko: "카테고리",
                    }),
                    text("Currencies", "Währungen", "Monedas", "Devises", "Moedas", {
                        it: "Valute",
                        nl: "Valuta",
                        ja: "通貨",
                        ko: "통화",
                    }),
                ],
                title: text(
                    "Export your transactions first",
                    "Exportiere zuerst deine Transaktionen",
                    "Primero exporta tus transacciones",
                    "Exportez d'abord vos transactions",
                    "Primeiro exporte suas transações",
                    {
                        it: "Esporta prima le tue transazioni",
                        nl: "Exporteer eerst je transacties",
                        ja: "先に取引をエクスポートしてください",
                        ko: "먼저 거래 내역을 내보내세요",
                    }
                ),
            },
            backupTitle: text(
                "Make a backup first",
                "Zuerst ein Backup erstellen",
                "Haz un respaldo primero",
                "Faites d'abord une sauvegarde",
                "Faça um backup primeiro",
                {
                    it: "Fai prima un backup",
                    nl: "Maak eerst een back-up",
                    ja: "まずバックアップを作成",
                    ko: "먼저 백업 만들기",
                }
            ),
            choose: text(
                "Choose the backup",
                "Backup wählen",
                "Elegir el respaldo",
                "Choisir la sauvegarde",
                "Escolher o backup",
                {
                    "pt-PT": "Escolher a cópia",
                    it: "Scegli il backup",
                    nl: "Kies de back-up",
                    ja: "バックアップを選択",
                    ko: "백업 선택",
                }
            ),
            comesOver: text(
                "Comes over",
                "Wird übernommen",
                "Qué se importa",
                "Ce qui est importé",
                "O que vem junto",
                { it: "Cosa viene importato", nl: "Wat meekomt", ja: "取り込まれるもの", ko: "가져오는 항목" }
            ),
            drop: text(
                "Drop your backup here",
                "Lege dein Backup hier ab",
                "Suelta tu respaldo aquí",
                "Déposez votre sauvegarde ici",
                "Solte seu backup aqui",
                {
                    it: "Trascina qui il tuo backup",
                    nl: "Zet je back-up hier neer",
                    ja: "バックアップをここにドロップ",
                    ko: "백업을 여기에 놓으세요",
                }
            ),
            dropHint: text(
                "The file ends in .mmbackup",
                "Die Datei endet auf .mmbackup",
                "El archivo termina en .mmbackup",
                "Le fichier se termine par .mmbackup",
                "O arquivo termina em .mmbackup",
                {
                    "pt-PT": "O ficheiro termina em .mmbackup",
                    it: "Il file termina con .mmbackup",
                    nl: "Het bestand eindigt op .mmbackup",
                    ja: "ファイル名は.mmbackupで終わります",
                    ko: "파일 이름이 .mmbackup으로 끝나요",
                }
            ),
            items: [
                text(
                    "Entries and transfers",
                    "Einträge und Umbuchungen",
                    "Movimientos y transferencias",
                    "Opérations et virements",
                    "Lançamentos e transferências",
                    {
                        "pt-PT": "Registos e transferências",
                        it: "Movimenti e trasferimenti",
                        nl: "Transacties en overboekingen",
                        ja: "記録と振替",
                        ko: "기록과 이체",
                    }
                ),
                text(
                    "Accounts and balances",
                    "Konten und Kontostände",
                    "Cuentas y saldos",
                    "Comptes et soldes",
                    "Contas e saldos",
                    { it: "Conti e saldi", nl: "Rekeningen en saldo's", ja: "口座と残高", ko: "계좌와 잔액" }
                ),
                text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                    it: "Categorie",
                    nl: "Categorieën",
                    ja: "カテゴリ",
                    ko: "카테고리",
                }),
                text(
                    "Monthly budgets",
                    "Monatliche Budgets",
                    "Presupuestos mensuales",
                    "Budgets mensuels",
                    "Orçamentos mensais",
                    { it: "Budget mensili", nl: "Maandbudgetten", ja: "月ごとの予算", ko: "월별 예산" }
                ),
                text(
                    "Currencies and rates",
                    "Währungen und Kurse",
                    "Monedas y tasas",
                    "Devises et taux",
                    "Moedas e taxas",
                    {
                        "es-ES": "Monedas y Tipos de cambio",
                        it: "Valute e tassi",
                        nl: "Valuta en koersen",
                        ja: "通貨とレート",
                        ko: "통화와 환율",
                    }
                ),
            ],
            nothingFinal: text(
                "Nothing is final",
                "Nichts ist endgültig",
                "Nada es definitivo",
                "Rien n'est définitif",
                "Nada é definitivo",
                { it: "Niente è definitivo", nl: "Niets is definitief", ja: "確定はしません", ko: "확정되는 건 없어요" }
            ),
            nothingFinalBody: text(
                "You check everything before it's written, and you can undo the import from History.",
                "Du prüfst alles, bevor es geschrieben wird, und kannst den Import im Verlauf rückgängig machen.",
                "Revisas todo antes de que se escriba, y puedes deshacer la importación desde el Historial.",
                "Vous vérifiez tout avant l'écriture, et vous pouvez annuler l'import depuis l'Historique.",
                "Você confere tudo antes de gravar e pode desfazer a importação pelo Histórico.",
                {
                    "pt-PT": "Confere tudo antes de gravar e pode desfazer a importação pelo Histórico.",
                    it: "Controlli tutto prima che venga scritto e puoi annullare l'importazione dalla Cronologia.",
                    nl: "Je controleert alles voordat het wordt weggeschreven, en je kunt de import ongedaan maken via Geschiedenis.",
                    ja: "書き込む前にすべて確認でき、インポートは履歴から取り消せます。",
                    ko: "저장하기 전에 모두 확인할 수 있고, 가져오기는 내역에서 취소할 수 있어요.",
                }
            ),
            steps: [
                text(
                    "In Money Manager, open Settings and find Backup.",
                    "Öffne in Money Manager die Einstellungen und such nach Backup.",
                    "En Money Manager, abre Ajustes y busca Respaldo.",
                    "Dans Money Manager, ouvrez Réglages et trouvez Sauvegarde.",
                    "No Money Manager, abra Ajustes e encontre Backup.",
                    {
                        it: "In Money Manager, apri Impostazioni e cerca Backup.",
                        nl: "Open in Money Manager de Instellingen en zoek Back-up.",
                        ja: "Money Managerで設定を開き、バックアップを探します。",
                        ko: "Money Manager에서 설정을 열고 백업을 찾으세요.",
                    }
                ),
                text(
                    "Create a backup and share it to this computer.",
                    "Erstelle ein Backup und teile es an diesen Computer.",
                    "Crea un respaldo y pásalo a esta computadora.",
                    "Créez une sauvegarde et transférez-la sur cet ordinateur.",
                    "Crie um backup e passe-o para este computador.",
                    {
                        "es-ES": "Crea un respaldo y pásalo a esta ordenador.",
                        it: "Crea un backup e condividilo con questo computer.",
                        nl: "Maak een back-up en deel die met deze computer.",
                        ja: "バックアップを作成し、このコンピュータに共有します。",
                        ko: "백업을 만들어 이 컴퓨터로 공유하세요.",
                    }
                ),
                text(
                    "Drop it below, or choose it.",
                    "Lege es unten ab oder wähle es aus.",
                    "Suéltalo abajo, o elígelo.",
                    "Déposez-la ci-dessous, ou choisissez-la.",
                    "Solte-o abaixo, ou escolha-o.",
                    {
                        it: "Rilascialo qui sotto o sceglilo.",
                        nl: "Zet hem hieronder neer, of kies hem.",
                        ja: "下にドロップするか、ファイルを選択してください。",
                        ko: "아래에 놓거나 파일을 선택하세요.",
                    }
                ),
            ],
        },
        overview: {
            accounts: text("Accounts", "Konten", "Cuentas", "Comptes", "Contas", {
                it: "Conti",
                nl: "Rekeningen",
                ja: "口座",
                ko: "계좌",
            }),
            accountsDetail: text(
                "{open} open, {hidden} hidden",
                "{open} offen, {hidden} ausgeblendet",
                "{open} abiertas, {hidden} ocultas",
                "{open} ouverts, {hidden} masqués",
                "{open} abertas, {hidden} ocultas",
                {
                    it: "{open} aperti, {hidden} nascosti",
                    nl: "{open} open, {hidden} verborgen",
                    ja: "表示中{open}件、非表示{hidden}件",
                    ko: "표시 {open}개, 숨김 {hidden}개",
                }
            ),
            budgets: text(
                "Monthly budgets",
                "Monatliche Budgets",
                "Presupuestos mensuales",
                "Budgets mensuels",
                "Orçamentos mensais",
                { it: "Budget mensili", nl: "Maandbudgetten", ja: "月ごとの予算", ko: "월별 예산" }
            ),
            budgetsDetail: text("{n} budgets", "{n} Budgets", "{n} presupuestos", "{n} budgets", "{n} orçamentos", {
                it: "{n} budget",
                nl: "{n} budgetten",
                ja: "予算{n}件",
                ko: "예산 {n}개",
            }),
            categories: text("Categories", "Kategorien", "Categorías", "Catégories", "Categorias", {
                it: "Categorie",
                nl: "Categorieën",
                ja: "カテゴリ",
                ko: "카테고리",
            }),
            categoriesDetail: text(
                "{matched} matched, {created} new",
                "{matched} zugeordnet, {created} neu",
                "{matched} emparejadas, {created} nuevas",
                "{matched} associées, {created} nouvelles",
                "{matched} associadas, {created} novas",
                {
                    it: "{matched} abbinati, {created} nuovi",
                    nl: "{matched} gekoppeld, {created} nieuw",
                    ja: "一致{matched}件、新規{created}件",
                    ko: "일치 {matched}개, 새 항목 {created}개",
                }
            ),
            comingOver: text(
                "Coming over",
                "Wird übernommen",
                "Lo que se importa",
                "Ce qui est importé",
                "O que vem junto",
                { it: "Cosa verrà importato", nl: "Wat er meekomt", ja: "取り込まれる内容", ko: "가져올 내용" }
            ),
            currencies: text("Currencies", "Währungen", "Monedas", "Devises", "Moedas", {
                it: "Valute",
                nl: "Valuta",
                ja: "通貨",
                ko: "통화",
            }),
            currenciesDetail: text(
                "{list} at {app}'s rates",
                "{list} zu den Kursen von {app}",
                "{list} a las tasas de {app}",
                "{list} aux taux de {app}",
                "{list} nas taxas do {app}",
                {
                    "es-ES": "{list} a las Tipos de cambio de {app}",
                    it: "{list} ai tassi di {app}",
                    nl: "{list} tegen de koersen van {app}",
                    ja: "{app}のレートで{list}",
                    ko: "{app} 환율로 {list}",
                }
            ),
            deletedAccounts: text(
                "Deleted accounts",
                "Gelöschte Konten",
                "Cuentas eliminadas",
                "Comptes supprimés",
                "Contas excluídas",
                {
                    "pt-PT": "Contas eliminadas",
                    it: "Conti eliminati",
                    nl: "Verwijderde rekeningen",
                    ja: "削除された口座",
                    ko: "삭제된 계좌",
                }
            ),
            deletedEntries: text(
                "Deleted entries",
                "Gelöschte Einträge",
                "Movimientos eliminados",
                "Opérations supprimées",
                "Lançamentos excluídos",
                {
                    "pt-PT": "Registos eliminados",
                    it: "Movimenti eliminati",
                    nl: "Verwijderde transacties",
                    ja: "削除された記録",
                    ko: "삭제된 기록",
                }
            ),
            entries: text("{n} entries", "{n} Einträge", "{n} movimientos", "{n} opérations", "{n} lançamentos", {
                "pt-PT": "{n} registos",
                it: "{n} movimenti",
                nl: "{n} transacties",
                ja: "{n}件の記録",
                ko: "기록 {n}건",
            }),
            leftBehind: text("Left behind", "Zurückgelassen", "Lo que se queda", "Ce qui reste", "O que fica", {
                it: "Lasciati indietro",
                nl: "Achtergelaten",
                ja: "取り込まないもの",
                ko: "가져오지 않는 항목",
            }),
            needs: text(
                "Needs a look",
                "Braucht einen Blick",
                "Requiere atención",
                "À vérifier",
                "Precisa de atenção",
                { it: "Da controllare", nl: "Even bekijken", ja: "要確認", ko: "확인 필요" }
            ),
            noCategory: text(
                "{n} with no category",
                "{n} ohne Kategorie",
                "{n} sin categoría",
                "{n} sans catégorie",
                "{n} sem categoria",
                {
                    it: "{n} senza categoria",
                    nl: "{n} zonder categorie",
                    ja: "{n}件がカテゴリなし",
                    ko: "{n}건은 카테고리 없음",
                }
            ),
            offMany: text(
                "Balances don't add up",
                "Kontostände stimmen nicht",
                "Los saldos no cuadran",
                "Les soldes ne concordent pas",
                "Os saldos não batem",
                {
                    it: "I saldi non quadrano",
                    nl: "Saldo's kloppen niet",
                    ja: "残高が合いません",
                    ko: "잔액이 맞지 않아요",
                }
            ),
            offManyDetail: text(
                "{n} accounts are off",
                "{n} Konten weichen ab",
                "{n} cuentas con diferencia",
                "{n} comptes avec un écart",
                "{n} contas com diferença",
                {
                    it: "{n} conti non quadrano",
                    nl: "{n} rekeningen kloppen niet",
                    ja: "{n}件の口座が合いません",
                    ko: "계좌 {n}개가 맞지 않아요",
                }
            ),
            offOne: text(
                "{name} doesn't add up",
                "{name} stimmt nicht",
                "{name} no cuadra",
                "{name} ne concorde pas",
                "{name} não bate",
                {
                    it: "{name} non quadra",
                    nl: "{name} klopt niet",
                    ja: "{name}が合いません",
                    ko: "{name}이(가) 맞지 않아요",
                }
            ),
            offOneDetail: text(
                "Off by {amount}",
                "Abweichung von {amount}",
                "Diferencia de {amount}",
                "Écart de {amount}",
                "Diferença de {amount}",
                { it: "Differenza di {amount}", nl: "{amount} verschil", ja: "{amount}の差", ko: "{amount} 차이" }
            ),
            pairs: text(
                "{n} look like transfers",
                "{n} sehen nach Umbuchungen aus",
                "{n} parecen transferencias",
                "{n} ressemblent à des virements",
                "{n} parecem transferências",
                {
                    it: "{n} sembrano trasferimenti",
                    nl: "{n} lijken op overboekingen",
                    ja: "{n}件が振替に見えます",
                    ko: "이체로 보이는 항목 {n}건",
                }
            ),
            range: text("{from} to {to}", "{from} nach {to}", "{from} a {to}", "{from} à {to}", "{from} a {to}", {
                it: "Da {from} a {to}",
                nl: "{from} naar {to}",
                ja: "{from}から{to}",
                ko: "{from}에서 {to}(으)로",
            }),
            reminders: text("Reminders", "Erinnerungen", "Recordatorios", "Rappels", "Lembretes", {
                it: "Promemoria",
                nl: "Herinneringen",
                ja: "リマインダー",
                ko: "리마인더",
            }),
            setUp: text(
                "Set up for you",
                "Für dich eingerichtet",
                "Preparado para ti",
                "Préparé pour vous",
                "Preparado para você",
                {
                    "pt-PT": "Preparado para si",
                    it: "Impostati per te",
                    nl: "Voor je ingesteld",
                    ja: "自動で設定",
                    ko: "자동으로 설정됨",
                }
            ),
            starting: text("Starting from", "Ab", "Empezando desde", "À partir de", "Começando de", {
                "pt-PT": "A começar de",
                it: "Si parte da",
                nl: "Beginnend bij",
                ja: "開始日",
                ko: "시작 시점",
            }),
            startingAll: text(
                "Everything in the backup",
                "Alles im Backup",
                "Todo lo del respaldo",
                "Tout le contenu de la sauvegarde",
                "Tudo do backup",
                {
                    it: "Tutto quello che c'è nel backup",
                    nl: "Alles in de back-up",
                    ja: "バックアップの全件",
                    ko: "백업에 있는 모든 항목",
                }
            ),
            startingCutoff: text(
                "Up to {day}, Outlayr has the rest",
                "Bis {day}, den Rest hat Outlayr",
                "Hasta el {day}, Outlayr tiene el resto",
                "Jusqu'au {day}, Outlayr a le reste",
                "Até {day}, o Outlayr tem o resto",
                {
                    it: "Fino al {day}, il resto lo ha già Outlayr",
                    nl: "Tot {day}, de rest heeft Outlayr al",
                    ja: "{day}まで。残りはOutlayrにあります",
                    ko: "{day}까지만. 나머지는 Outlayr에 있어요",
                }
            ),
            startingSkip: text(
                "Everything, matches skipped",
                "Alles, Übereinstimmungen übersprungen",
                "Todo, sin las coincidencias",
                "Tout, sans les doublons",
                "Tudo, sem as coincidências",
                {
                    it: "Tutto, corrispondenze escluse",
                    nl: "Alles, overeenkomsten overgeslagen",
                    ja: "すべて、一致分はスキップ",
                    ko: "모두, 일치 항목은 건너뛰기",
                }
            ),
            unreadRows: text(
                "Rows Outlayr couldn't read",
                "Zeilen, die Outlayr nicht lesen konnte",
                "Filas que Outlayr no pudo leer",
                "Lignes qu'Outlayr n'a pas pu lire",
                "Linhas que o Outlayr não conseguiu ler",
                {
                    it: "Righe che Outlayr non è riuscito a leggere",
                    nl: "Rijen die Outlayr niet kon lezen",
                    ja: "Outlayrが読み取れなかった行",
                    ko: "Outlayr가 읽지 못한 행",
                }
            ),
            unresolvedOne: text(
                "Choose where {n} account goes before importing.",
                "Wähle, wohin {n} Konto geht, bevor du importierst.",
                "Elige a dónde va {n} cuenta antes de importar.",
                "Choisissez où va {n} compte avant d'importer.",
                "Escolha para onde vai {n} conta antes de importar.",
                {
                    it: "Scegli dove va {n} conto prima di importare.",
                    nl: "Kies waar {n} rekening heen gaat voordat je importeert.",
                    ja: "{n}件の口座の振り分け先を選んでからインポートしてください。",
                    ko: "가져오기 전에 {n}개 계좌의 들어갈 곳을 선택하세요.",
                }
            ),
            unresolvedOther: text(
                "Choose where {n} accounts go before importing.",
                "Wähle, wohin {n} Konten gehen, bevor du importierst.",
                "Elige a dónde van {n} cuentas antes de importar.",
                "Choisissez où vont {n} comptes avant d'importer.",
                "Escolha para onde vão {n} contas antes de importar.",
                {
                    it: "Scegli dove vanno {n} conti prima di importare.",
                    nl: "Kies waar {n} rekeningen heen gaan voordat je importeert.",
                    ja: "{n}件の口座の振り分け先を選んでからインポートしてください。",
                    ko: "가져오기 전에 {n}개 계좌의 들어갈 곳을 선택하세요.",
                }
            ),
            undo: text("Undo", "Rückgängig", "Deshacer", "Annuler", "Desfazer", {
                it: "Annulla",
                nl: "Ongedaan maken",
                ja: "元に戻す",
                ko: "실행 취소",
            }),
            undoBody: text(
                "You can undo it from Import, History.",
                "Du kannst es unter Import, Verlauf rückgängig machen.",
                "Puedes deshacerlo desde Importar, Historial.",
                "Vous pouvez l'annuler depuis Importer, Historique.",
                "Você pode desfazer em Importar, Histórico.",
                {
                    "pt-PT": "Pode desfazer em Importar, Histórico.",
                    it: "Puoi annullarla da Importa, Cronologia.",
                    nl: "Je kunt het ongedaan maken via Importeren, Geschiedenis.",
                    ja: "インポートの履歴から取り消せます。",
                    ko: "가져오기의 내역에서 취소할 수 있어요.",
                }
            ),
        },
        reading: {
            file: text("File", "Datei", "Archivo", "Fichier", "Arquivo", {
                "pt-PT": "Ficheiro",
                it: "File",
                nl: "Bestand",
                ja: "ファイル",
                ko: "파일",
            }),
            local: text(
                "Read on this device",
                "Auf diesem Gerät gelesen",
                "Se lee en este dispositivo",
                "Lu sur cet appareil",
                "Lido neste dispositivo",
                {
                    it: "Letto su questo dispositivo",
                    nl: "Op dit apparaat gelezen",
                    ja: "このデバイスで読み取り",
                    ko: "이 기기에서 읽음",
                }
            ),
            next: text("Comes next", "Als Nächstes", "Lo que sigue", "La suite", "O que vem a seguir", {
                it: "Poi",
                nl: "Hierna",
                ja: "このあと",
                ko: "다음 단계",
            }),
            nextBody: text(
                "You check accounts, categories and balances before anything is written.",
                "Du prüfst Konten, Kategorien und Kontostände, bevor etwas geschrieben wird.",
                "Revisas cuentas, categorías y saldos antes de que se escriba nada.",
                "Vous vérifiez comptes, catégories et soldes avant toute écriture.",
                "Você confere contas, categorias e saldos antes de gravar qualquer coisa.",
                {
                    "pt-PT": "Confere contas, categorias e saldos antes de gravar qualquer coisa.",
                    it: "Controlli conti, categorie e saldi prima che venga scritto qualcosa.",
                    nl: "Je controleert rekeningen, categorieën en saldo's voordat er iets wordt weggeschreven.",
                    ja: "書き込む前に、口座、カテゴリ、残高を確認できます。",
                    ko: "무엇이든 저장하기 전에 계좌, 카테고리, 잔액을 확인해요.",
                }
            ),
            reading: text(
                "Reading the backup…",
                "Backup wird gelesen…",
                "Leyendo el respaldo…",
                "Lecture de la sauvegarde…",
                "Lendo o backup…",
                {
                    "pt-PT": "A ler a cópia…",
                    it: "Lettura del backup…",
                    nl: "De back-up lezen…",
                    ja: "バックアップを読み取り中…",
                    ko: "백업을 읽는 중…",
                }
            ),
            title: text(
                "Open the backup",
                "Backup öffnen",
                "Abrir el respaldo",
                "Ouvrir la sauvegarde",
                "Abrir o backup",
                { it: "Apri il backup", nl: "Open de back-up", ja: "バックアップを開く", ko: "백업 열기" }
            ),
        },
        start: {
            all: text("Bring everything", "Alles übernehmen", "Traer todo", "Tout importer", "Trazer tudo", {
                it: "Importa tutto",
                nl: "Alles meenemen",
                ja: "すべて取り込む",
                ko: "모두 가져오기",
            }),
            allHint: text(
                "Those days may count twice.",
                "Diese Tage könnten doppelt zählen.",
                "Esos días podrían contarse dos veces.",
                "Ces jours pourraient compter deux fois.",
                "Esses dias podem contar duas vezes.",
                {
                    it: "Quei giorni potrebbero contare due volte.",
                    nl: "Die dagen tellen mogelijk dubbel.",
                    ja: "その期間は二重に数えられる可能性があります。",
                    ko: "그 기간은 이중으로 집계될 수 있어요.",
                }
            ),
            both: text(
                "Both have entries from {day}",
                "Beide haben Einträge ab dem {day}",
                "Ambos tienen movimientos desde el {day}",
                "Les deux ont des opérations depuis le {day}",
                "Ambos têm lançamentos desde {day}",
                {
                    "pt-PT": "Ambos têm registos desde {day}",
                    it: "Entrambi hanno movimenti dal {day}",
                    nl: "Beide hebben transacties vanaf {day}",
                    ja: "どちらにも{day}からの記録があります",
                    ko: "둘 다 {day}부터 기록이 있어요",
                }
            ),
            cutoff: text(
                "Stop {app} before {day}",
                "{app} vor dem {day} beenden",
                "Parar {app} antes del {day}",
                "Arrêter {app} avant le {day}",
                "Parar o {app} antes de {day}",
                {
                    it: "Smetti di usare {app} prima del {day}",
                    nl: "Stop met {app} vóór {day}",
                    ja: "{day}より前に{app}の使用をやめてください",
                    ko: "{day} 전에 {app} 사용을 멈추세요",
                }
            ),
            cutoffHint: text(
                "Your Outlayr entries from then stay as they are.",
                "Deine Outlayr-Einträge ab dann bleiben, wie sie sind.",
                "Tus movimientos de Outlayr desde entonces quedan como están.",
                "Vos opérations Outlayr à partir de là restent telles quelles.",
                "Seus lançamentos do Outlayr a partir daí ficam como estão.",
                {
                    "pt-PT": "Seus registos do Outlayr a partir daí ficam como estão.",
                    it: "I tuoi movimenti di Outlayr di allora restano come sono.",
                    nl: "Je transacties in Outlayr van die tijd blijven zoals ze zijn.",
                    ja: "その時点以降のOutlayrの記録はそのまま残ります。",
                    ko: "그때부터 Outlayr에 있던 기록은 그대로 유지돼요.",
                }
            ),
            entries: text("{n} entries", "{n} Einträge", "{n} movimientos", "{n} opérations", "{n} lançamentos", {
                "pt-PT": "{n} registos",
                it: "{n} movimenti",
                nl: "{n} transacties",
                ja: "{n}件の記録",
                ko: "기록 {n}건",
            }),
            from: text("From {day}", "Ab dem {day}", "Desde el {day}", "À partir du {day}", "A partir de {day}", {
                it: "Dal {day}",
                nl: "Vanaf {day}",
                ja: "{day}から",
                ko: "{day}부터",
            }),
            inMm: text("In {app}", "In {app}", "En {app}", "Dans {app}", "No {app}", {
                it: "In {app}",
                nl: "In {app}",
                ja: "{app}内",
                ko: "{app} 안",
            }),
            inOutlayr: text("In Outlayr", "In Outlayr", "En Outlayr", "Dans Outlayr", "No Outlayr", {
                it: "In Outlayr",
                nl: "In Outlayr",
                ja: "Outlayr内",
                ko: "Outlayr에 있음",
            }),
            question: text(
                "What should happen to those days?",
                "Was soll mit diesen Tagen passieren?",
                "¿Qué pasa con esos días?",
                "Que faire de ces jours ?",
                "O que fazer com esses dias?",
                {
                    it: "Cosa deve succedere a quei giorni?",
                    nl: "Wat moet er met die dagen gebeuren?",
                    ja: "その期間はどうしますか？",
                    ko: "그 기간은 어떻게 할까요?",
                }
            ),
            same: text(
                "Same in both",
                "In beiden gleich",
                "Iguales en ambos",
                "Identiques dans les deux",
                "Iguais nos dois",
                { it: "Uguali in entrambi", nl: "Gelijk in beide", ja: "両方で同じ", ko: "양쪽이 같음" }
            ),
            skip: text(
                "Bring everything, skip matches",
                "Alles übernehmen, Übereinstimmungen überspringen",
                "Traer todo, omitir coincidencias",
                "Tout importer, ignorer les doublons",
                "Trazer tudo, pular coincidências",
                {
                    it: "Importa tutto, salta le corrispondenze",
                    nl: "Alles meenemen, overeenkomsten overslaan",
                    ja: "すべて取り込み、一致分はスキップ",
                    ko: "모두 가져오기, 일치 항목은 건너뛰기",
                }
            ),
            skipHint: text(
                "Same account, day, amount and currency count as a match. Found: {n}.",
                "Gleiches Konto, gleicher Tag, Betrag und gleiche Währung zählen als Übereinstimmung. Gefunden: {n}.",
                "Misma cuenta, día, monto y moneda cuentan como coincidencia. Encontradas: {n}.",
                "Même compte, jour, montant et devise comptent comme un doublon. Trouvés : {n}.",
                "Mesma conta, dia, valor e moeda contam como coincidência. Encontradas: {n}.",
                {
                    "es-ES": "Misma cuenta, día, importe y moneda cuentan como coincidencia. Encontradas: {n}.",
                    it: "Stesso conto, stesso giorno, importo e valuta contano come corrispondenza. Trovati: {n}.",
                    nl: "Dezelfde rekening, dezelfde dag, hetzelfde bedrag en dezelfde valuta tellen als overeenkomst. Gevonden: {n}.",
                    ja: "口座、日付、金額、通貨が同じものは一致とみなします。見つかった件数：{n}。",
                    ko: "계좌, 날짜, 금액, 통화가 같으면 일치로 봐요. 찾은 수: {n}.",
                }
            ),
            skipHintPending: text(
                "Same account, day, amount and currency count as a match. Counted once every account has a currency.",
                "Gleiches Konto, gleicher Tag, Betrag und gleiche Währung zählen als Übereinstimmung. Gezählt, sobald jedes Konto eine Währung hat.",
                "Misma cuenta, día, monto y moneda cuentan como coincidencia. Se cuentan cuando cada cuenta tenga moneda.",
                "Même compte, jour, montant et devise comptent comme un doublon. Comptés une fois que chaque compte a une devise.",
                "Mesma conta, dia, valor e moeda contam como coincidência. Contadas quando cada conta tiver moeda.",
                {
                    "es-ES":
                        "Misma cuenta, día, importe y moneda cuentan como coincidencia. Se cuentan cuando cada cuenta tenga moneda.",
                    it: "Stesso conto, stesso giorno, importo e valuta contano come corrispondenza. Contati quando ogni conto ha una valuta.",
                    nl: "Dezelfde rekening, dezelfde dag, hetzelfde bedrag en dezelfde valuta tellen als overeenkomst. Geteld zodra elke rekening een valuta heeft.",
                    ja: "口座、日付、金額、通貨が同じものは一致とみなします。すべての口座の通貨が決まると数えます。",
                    ko: "계좌, 날짜, 금액, 통화가 같으면 일치로 봐요. 모든 계좌의 통화를 정하면 세어요.",
                }
            ),
            title: text("Starting from", "Ab", "Empezando desde", "À partir de", "Começando de", {
                "pt-PT": "A começar de",
                it: "Si parte da",
                nl: "Beginnend bij",
                ja: "開始日",
                ko: "시작 시점",
            }),
            why: text(
                "Why it matters",
                "Warum das wichtig ist",
                "Por qué importa",
                "Pourquoi c'est important",
                "Por que importa",
                { it: "Perché conta", nl: "Waarom het ertoe doet", ja: "重要な理由", ko: "중요한 이유" }
            ),
            whyBody: text(
                "Importing a day twice doubles what you spent. The default keeps the entries you already logged here.",
                "Wird ein Tag doppelt importiert, verdoppelt sich, was du ausgegeben hast. Die Standardeinstellung behält die Einträge, die du hier schon erfasst hast.",
                "Importar un día dos veces duplica lo que gastaste. Lo predeterminado conserva los movimientos que ya registraste aquí.",
                "Importer un jour deux fois double vos dépenses. Par défaut, on garde les opérations déjà saisies ici.",
                "Importar um dia duas vezes dobra o que você gastou. O padrão mantém os lançamentos que você já registrou aqui.",
                {
                    "pt-PT":
                        "Importar um dia duas vezes dobra o que gastou. O padrão mantém os registos que já registou aqui.",
                    it: "Importare un giorno due volte raddoppia ciò che hai speso. L'impostazione predefinita mantiene i movimenti che hai già registrato qui.",
                    nl: "Een dag twee keer importeren verdubbelt wat je hebt uitgegeven. De standaardkeuze houdt de transacties die je hier al hebt vastgelegd.",
                    ja: "同じ日を2回インポートすると、支出が二重になります。デフォルトでは、ここに記録済みのものを残します。",
                    ko: "같은 날을 두 번 가져오면 지출이 두 배가 돼요. 기본값은 여기에 이미 기록한 내용을 남겨요.",
                }
            ),
        },
        uncategorized: {
            account: text("Account", "Konto", "Cuenta", "Compte", "Conta", {
                it: "Conto",
                nl: "Rekening",
                ja: "口座",
                ko: "계좌",
            }),
            amount: text("Amount", "Betrag", "Monto", "Montant", "Valor", {
                "es-ES": "Importe",
                it: "Importo",
                nl: "Bedrag",
                ja: "金額",
                ko: "금액",
            }),
            date: text("Date", "Datum", "Fecha", "Date", "Data", { it: "Data", nl: "Datum", ja: "日付", ko: "날짜" }),
            from: text("From", "Von", "Desde", "De", "De", { it: "Da", nl: "Van", ja: "元", ko: "출처" }),
            hide: text("Hide", "Ausblenden", "Ocultar", "Masquer", "Ocultar", {
                it: "Nascondi",
                nl: "Verbergen",
                ja: "非表示",
                ko: "숨기기",
            }),
            leave: text(
                "Leave them without one",
                "Ohne Kategorie lassen",
                "Dejarlos sin categoría",
                "Les laisser sans catégorie",
                "Deixar sem categoria",
                {
                    it: "Lasciali senza categoria",
                    nl: "Laat ze zonder categorie",
                    ja: "カテゴリなしのままにする",
                    ko: "카테고리 없이 두기",
                }
            ),
            leaveHint: text(
                "They still count in totals and balances.",
                "Sie zählen trotzdem in Summen und Kontoständen.",
                "Igual cuentan en los totales y saldos.",
                "Ils comptent quand même dans les totaux et les soldes.",
                "Continuam contando nos totais e saldos.",
                {
                    "pt-PT": "Continuam a contar nos totais e saldos.",
                    it: "Contano comunque nei totali e nei saldi.",
                    nl: "Ze tellen nog steeds mee in totalen en saldo's.",
                    ja: "合計と残高には含まれます。",
                    ko: "합계와 잔액에는 계속 포함돼요.",
                }
            ),
            makeTransfers: text(
                "Make them transfers",
                "Zu Umbuchungen machen",
                "Convertirlas en transferencias",
                "En faire des virements",
                "Transformar em transferências",
                {
                    it: "Trasformali in trasferimenti",
                    nl: "Maak er overboekingen van",
                    ja: "振替にする",
                    ko: "이체로 만들기",
                }
            ),
            more: text("{n} more", "{n} weitere", "{n} más", "{n} de plus", "mais {n}", {
                it: "Altri {n}",
                nl: "{n} meer",
                ja: "ほか{n}件",
                ko: "{n}건 더",
            }),
            noNote: text("No note", "Keine Notiz", "Sin nota", "Sans note", "Sem nota", {
                it: "Nessuna nota",
                nl: "Geen notitie",
                ja: "メモなし",
                ko: "메모 없음",
            }),
            note: text("Note", "Notiz", "Nota", "Note", "Nota", { it: "Nota", nl: "Notitie", ja: "メモ", ko: "메모" }),
            other: text(
                "Put them in Other",
                "In Sonstiges ablegen",
                "Ponerlos en Otros",
                "Les mettre dans Autre",
                "Colocar em Outros",
                { it: "Mettili in Altro", nl: "Zet ze in Overig", ja: "「その他」に入れる", ko: "기타로 넣기" }
            ),
            otherHint: text(
                "Expenses go to Other, income to Other income.",
                "Ausgaben kommen in Sonstiges, Einnahmen in Sonstige Einnahmen.",
                "Los gastos van a Otros, los ingresos a Otros ingresos.",
                "Les dépenses vont dans Autre, les revenus dans Autres revenus.",
                "As despesas vão para Outros, as receitas para Outras receitas.",
                {
                    it: "Le spese vanno in Altro, le entrate in Altre entrate.",
                    nl: "Uitgaven gaan naar Overig, inkomsten naar Overige inkomsten.",
                    ja: "支出は「その他」、収入は「その他の収入」に入ります。",
                    ko: "지출은 기타로, 수입은 기타 수입으로 들어가요.",
                }
            ),
            pairs: text(
                "{n} pairs look like a transfer",
                "{n} Paare sehen nach einer Umbuchung aus",
                "{n} pares parecen una transferencia",
                "{n} paires ressemblent à un virement",
                "{n} pares parecem uma transferência",
                {
                    it: "{n} coppie sembrano un trasferimento",
                    nl: "{n} paren lijken op een overboeking",
                    ja: "{n}組が振替に見えます",
                    ko: "{n}쌍이 이체로 보여요",
                }
            ),
            pairsHint: text(
                "Same day and amount, out of one account and into another.",
                "Gleicher Tag und Betrag, von einem Konto raus und auf ein anderes rein.",
                "Mismo día y monto, sale de una cuenta y entra en otra.",
                "Même jour et même montant, sortant d'un compte et entrant dans un autre.",
                "Mesmo dia e valor, sai de uma conta e entra em outra.",
                {
                    "es-ES": "Mismo día e importe, sale de una cuenta y entra en otra.",
                    it: "Stesso giorno e importo, in uscita da un conto e in entrata in un altro.",
                    nl: "Dezelfde dag en hetzelfde bedrag, van de ene rekening naar de andere.",
                    ja: "同じ日と金額で、ある口座から出て別の口座に入っています。",
                    ko: "같은 날 같은 금액이 한 계좌에서 나가 다른 계좌로 들어갔어요.",
                }
            ),
            rest: text("The other {n}", "Die anderen {n}", "Los otros {n}", "Les {n} autres", "Os outros {n}", {
                it: "Gli altri {n}",
                nl: "De andere {n}",
                ja: "残りの{n}件",
                ko: "나머지 {n}건",
            }),
            show: text("Show", "Anzeigen", "Mostrar", "Afficher", "Mostrar", {
                it: "Mostra",
                nl: "Tonen",
                ja: "表示",
                ko: "표시",
            }),
            subtitle: text(
                "Expenses {expense}, income {income}",
                "Ausgaben {expense}, Einnahmen {income}",
                "Gastos {expense}, ingresos {income}",
                "Dépenses {expense}, revenus {income}",
                "Despesas {expense}, receitas {income}",
                {
                    it: "Spese {expense}, entrate {income}",
                    nl: "Uitgaven {expense}, inkomsten {income}",
                    ja: "支出{expense}、収入{income}",
                    ko: "지출 {expense}, 수입 {income}",
                }
            ),
            title: text("No category", "Keine Kategorie", "Sin categoría", "Sans catégorie", "Sem categoria", {
                it: "Nessuna categoria",
                nl: "Geen categorie",
                ja: "カテゴリなし",
                ko: "카테고리 없음",
            }),
            to: text("To", "Nach", "Hasta", "Vers", "Para", { it: "A", nl: "Naar", ja: "振替先", ko: "받는 곳" }),
            treatAlike: text(
                "Treat them like the rest",
                "Wie den Rest behandeln",
                "Tratarlas como el resto",
                "Les traiter comme le reste",
                "Tratar como o resto",
                {
                    it: "Trattali come gli altri",
                    nl: "Behandel ze zoals de rest",
                    ja: "ほかと同じように扱う",
                    ko: "나머지와 똑같이 처리",
                }
            ),
        },
        wrong: {
            bluecoinsBody: text(
                "In Bluecoins, open Settings › Data Management › Phone Storage, make a new backup and choose that .fydb file.",
                "Öffne in Bluecoins Einstellungen › Datenmanagement › Telefonspeicher, erstelle eine neue Sicherung und wähle diese .fydb-Datei.",
                "En Bluecoins, abre Ajustes › Gestión de datos › Almacenamiento del teléfono, haz una copia nueva y elige ese archivo .fydb.",
                "Dans Bluecoins, ouvrez Paramètres › Gestion des données › Stockage du téléphone, faites une nouvelle sauvegarde et choisissez ce fichier .fydb.",
                "No Bluecoins, abra Configurações › Gestão de Dados › Armazenamento do Telefone, faça um novo backup e escolha esse arquivo .fydb.",
                {
                    "pt-PT":
                        "No Bluecoins, abra Configurações › Gestão de Dados › Armazenamento do Telefone, faça uma nova cópia e escolha esse ficheiro .fydb.",
                    it: "In Bluecoins, apri Impostazioni › Gestione dati › Memoria del telefono, crea un nuovo backup e scegli quel file .fydb.",
                    nl: "Open in Bluecoins Instellingen › Gegevensbeheer › Telefoonopslag, maak een nieuwe back-up en kies dat .fydb-bestand.",
                    ja: "Bluecoinsで設定 › データ管理 › 端末ストレージを開き、新しいバックアップを作成して、その.fydbファイルを選んでください。",
                    ko: "Bluecoins에서 설정 › 데이터 관리 › 휴대폰 저장소를 열고 새 백업을 만든 뒤 그 .fydb 파일을 선택하세요.",
                }
            ),
            bluecoinsTitle: text(
                "This isn't a Bluecoins backup",
                "Das ist keine Bluecoins-Sicherung",
                "Esto no es una copia de Bluecoins",
                "Ce n'est pas une sauvegarde Bluecoins",
                "Isto não é um backup do Bluecoins",
                {
                    "pt-PT": "Isto não é uma cópia do Bluecoins",
                    it: "Questo non è un backup di Bluecoins",
                    nl: "Dit is geen Bluecoins-back-up",
                    ja: "これはBluecoinsのバックアップではありません",
                    ko: "Bluecoins 백업이 아니에요",
                }
            ),
            moneyProBody: text(
                "In Money Pro, open Reports › Transactions, export it as a PDF and choose that file.",
                "Öffne in Money Pro Berichte › Transaktionen, exportiere sie als PDF und wähle diese Datei.",
                "En Money Pro, abre Informes › Transacciones, expórtalo en PDF y elige ese archivo.",
                "Dans Money Pro, ouvrez Rapports › Transactions, exportez-le en PDF et choisissez ce fichier.",
                "No Money Pro, abra Relatórios › Transações, exporte em PDF e escolha esse arquivo.",
                {
                    it: "In Money Pro, apri Report › Transazioni, esportalo in PDF e scegli quel file.",
                    nl: "Open in Money Pro Rapporten › Transacties, exporteer het als pdf en kies dat bestand.",
                    ja: "Money Proでレポート › 取引を開き、PDFで書き出してそのファイルを選んでください。",
                    ko: "Money Pro에서 보고서 › 거래를 열고 PDF로 내보낸 뒤 그 파일을 선택하세요.",
                }
            ),
            moneyProTitle: text(
                "This isn't a Money Pro report",
                "Das ist kein Money-Pro-Bericht",
                "Esto no es un reporte de Money Pro",
                "Ce n'est pas un rapport Money Pro",
                "Isto não é um relatório do Money Pro",
                {
                    it: "Questo non è un report di Money Pro",
                    nl: "Dit is geen Money Pro-rapport",
                    ja: "これはMoney Proのレポートではありません",
                    ko: "Money Pro 보고서가 아니에요",
                }
            ),
            chooseOther: text(
                "Choose a different file",
                "Andere Datei wählen",
                "Elegir otro archivo",
                "Choisir un autre fichier",
                "Escolher outro arquivo",
                {
                    "pt-PT": "Escolher outro ficheiro",
                    it: "Scegli un altro file",
                    nl: "Kies een ander bestand",
                    ja: "別のファイルを選ぶ",
                    ko: "다른 파일 선택",
                }
            ),
            damaged: text("Damaged", "Beschädigt", "Dañado", "Endommagé", "Danificado", {
                it: "Danneggiato",
                nl: "Beschadigd",
                ja: "破損",
                ko: "손상됨",
            }),
            damagedBody: text(
                "Make a new backup and try again.",
                "Erstelle ein neues Backup und versuch es noch mal.",
                "Haz un respaldo nuevo e inténtalo de nuevo.",
                "Faites une nouvelle sauvegarde et réessayez.",
                "Faça um novo backup e tente de novo.",
                {
                    it: "Crea un nuovo backup e riprova.",
                    nl: "Maak een nieuwe back-up en probeer het opnieuw.",
                    ja: "バックアップを作り直して、もう一度お試しください。",
                    ko: "새 백업을 만들고 다시 시도해 주세요.",
                }
            ),
            damagedTitle: text(
                "This backup can't be read",
                "Dieses Backup kann nicht gelesen werden",
                "Este respaldo no se puede leer",
                "Cette sauvegarde est illisible",
                "Este backup não pode ser lido",
                {
                    it: "Impossibile leggere questo backup",
                    nl: "Deze back-up kan niet worden gelezen",
                    ja: "このバックアップは読み取れません",
                    ko: "이 백업을 읽을 수 없어요",
                }
            ),
            file: text("File", "Datei", "Archivo", "Fichier", "Arquivo", {
                "pt-PT": "Ficheiro",
                it: "File",
                nl: "Bestand",
                ja: "ファイル",
                ko: "파일",
            }),
            newer: text(
                "Newer version",
                "Neuere Version",
                "Versión más nueva",
                "Version plus récente",
                "Versão mais nova",
                { it: "Versione più recente", nl: "Nieuwere versie", ja: "新しいバージョン", ko: "더 최신 버전" }
            ),
            newerBody: text(
                "Reload Outlayr, then try again.",
                "Lade Outlayr neu und versuch es noch mal.",
                "Recarga Outlayr e inténtalo de nuevo.",
                "Rechargez Outlayr, puis réessayez.",
                "Recarregue o Outlayr e tente de novo.",
                {
                    it: "Ricarica Outlayr, poi riprova.",
                    nl: "Laad Outlayr opnieuw en probeer het dan nog eens.",
                    ja: "Outlayrを再読み込みして、もう一度お試しください。",
                    ko: "Outlayr를 새로고침한 뒤 다시 시도해 주세요.",
                }
            ),
            newerTitle: text(
                "This backup is from a newer version",
                "Dieses Backup stammt von einer neueren Version",
                "Este respaldo es de una versión más nueva",
                "Cette sauvegarde vient d'une version plus récente",
                "Este backup é de uma versão mais nova",
                {
                    it: "Questo backup proviene da una versione più recente",
                    nl: "Deze back-up komt van een nieuwere versie",
                    ja: "このバックアップは新しいバージョンのものです",
                    ko: "이 백업은 더 최신 버전에서 만들어졌어요",
                }
            ),
            notExportBody: text(
                "Export your transactions from {app} again and choose that file.",
                "Exportiere deine Transaktionen erneut aus {app} und wähle diese Datei.",
                "Exporta tus transacciones de {app} otra vez y elige ese archivo.",
                "Exportez à nouveau vos transactions depuis {app} et choisissez ce fichier.",
                "Exporte suas transações do {app} de novo e escolha esse arquivo.",
                {
                    it: "Esporta di nuovo le tue transazioni da {app} e scegli quel file.",
                    nl: "Exporteer je transacties opnieuw uit {app} en kies dat bestand.",
                    ja: "{app}から取引をもう一度エクスポートし、そのファイルを選んでください。",
                    ko: "{app}에서 거래 내역을 다시 내보내고 그 파일을 선택하세요.",
                }
            ),
            notExportTitle: text(
                "This isn't a {app} export",
                "Das ist kein {app}-Export",
                "Este archivo no es una exportación de {app}",
                "Ce n'est pas un export {app}",
                "Este arquivo não é uma exportação do {app}",
                {
                    it: "Questo non è un'esportazione di {app}",
                    nl: "Dit is geen export van {app}",
                    ja: "{app}のエクスポートではありません",
                    ko: "{app} 내보내기 파일이 아니에요",
                }
            ),
            notBackupBody: text(
                "Outlayr reads the .mmbackup file that Money Manager by Orange Dog creates.",
                "Outlayr liest die .mmbackup-Datei, die Money Manager von Orange Dog erstellt.",
                "Outlayr lee el archivo .mmbackup que crea Money Manager de Orange Dog.",
                "Outlayr lit le fichier .mmbackup que crée Money Manager d'Orange Dog.",
                "O Outlayr lê o arquivo .mmbackup criado pelo Money Manager da Orange Dog.",
                {
                    "pt-PT": "O Outlayr lê o ficheiro .mmbackup criado pelo Money Manager da Orange Dog.",
                    it: "Outlayr legge il file .mmbackup creato da Money Manager di Orange Dog.",
                    nl: "Outlayr leest het .mmbackup-bestand dat Money Manager van Orange Dog maakt.",
                    ja: "Outlayrは、Orange DogのMoney Managerが作成する.mmbackupファイルを読み取ります。",
                    ko: "Outlayr는 Orange Dog의 Money Manager가 만드는 .mmbackup 파일을 읽어요.",
                }
            ),
            notBackupTitle: text(
                "This isn't a Money Manager backup",
                "Das ist kein Money-Manager-Backup",
                "Esto no es un respaldo de Money Manager",
                "Ce n'est pas une sauvegarde Money Manager",
                "Este não é um backup do Money Manager",
                {
                    it: "Questo non è un backup di Money Manager",
                    nl: "Dit is geen back-up van Money Manager",
                    ja: "Money Managerのバックアップではありません",
                    ko: "Money Manager 백업이 아니에요",
                }
            ),
            notRead: text(
                "Not read, {size}",
                "Nicht gelesen, {size}",
                "Sin leer, {size}",
                "Non lu, {size}",
                "Não lido, {size}",
                {
                    it: "Non letto, {size}",
                    nl: "Niet gelezen, {size}",
                    ja: "未読み取り、{size}",
                    ko: "읽지 않음, {size}",
                }
            ),
            reasons: text("Other reasons", "Andere Gründe", "Otros motivos", "Autres raisons", "Outros motivos", {
                it: "Altri motivi",
                nl: "Andere redenen",
                ja: "その他の理由",
                ko: "기타 이유",
            }),
            realbyteBody: text(
                "It comes from Realbyte's Money Manager. Outlayr reads backups from Money Manager by Orange Dog.",
                "Sie stammt aus Money Manager von Realbyte. Outlayr liest Backups von Money Manager von Orange Dog.",
                "Viene de Money Manager de Realbyte. Outlayr lee respaldos de Money Manager de Orange Dog.",
                "Elle vient de Money Manager de Realbyte. Outlayr lit les sauvegardes de Money Manager d'Orange Dog.",
                "Ele vem do Money Manager da Realbyte. O Outlayr lê backups do Money Manager da Orange Dog.",
                {
                    "pt-PT": "Vem do Money Manager da Realbyte. O Outlayr lê cópias do Money Manager da Orange Dog.",
                    it: "Proviene da Money Manager di Realbyte. Outlayr legge i backup di Money Manager di Orange Dog.",
                    nl: "Hij komt van Money Manager van Realbyte. Outlayr leest back-ups van Money Manager van Orange Dog.",
                    ja: "RealbyteのMoney Managerのものです。OutlayrはOrange DogのMoney Managerのバックアップを読み取ります。",
                    ko: "Realbyte의 Money Manager에서 만든 파일이에요. Outlayr는 Orange Dog의 Money Manager 백업을 읽어요.",
                }
            ),
            realbyteTitle: text(
                "This backup is from a different Money Manager",
                "Dieses Backup stammt aus einem anderen Money Manager",
                "Este respaldo es de otro Money Manager",
                "Cette sauvegarde vient d'un autre Money Manager",
                "Este backup é de outro Money Manager",
                {
                    "pt-PT": "Esta cópia é de outro Money Manager",
                    it: "Questo backup proviene da un altro Money Manager",
                    nl: "Deze back-up komt van een andere Money Manager",
                    ja: "このバックアップは別のMoney Managerのものです",
                    ko: "이 백업은 다른 Money Manager에서 만들어졌어요",
                }
            ),
            title: text(
                "Can't read this file",
                "Diese Datei kann nicht gelesen werden",
                "No se puede leer este archivo",
                "Impossible de lire ce fichier",
                "Não foi possível ler este arquivo",
                {
                    "pt-PT": "Não foi possível ler este ficheiro",
                    it: "Impossibile leggere questo file",
                    nl: "Kan dit bestand niet lezen",
                    ja: "このファイルを読み取れません",
                    ko: "이 파일을 읽을 수 없어요",
                }
            ),
        },
        shell: {
            skipped: text("Skipped", "Übersprungen", "Omitidos", "Ignorés", "Ignorados", {
                it: "Saltati",
                nl: "Overgeslagen",
                ja: "スキップ",
                ko: "건너뜀",
            }),
            importHome: text("Import", "Import", "Importar", "Import", "Importar", {
                it: "Importa",
                nl: "Import",
                ja: "インポート",
                ko: "가져오기",
            }),
            change: text("Change", "Ändern", "Cambiar", "Modifier", "Mudar", {
                it: "Cambia",
                nl: "Wijzigen",
                ja: "変更",
                ko: "변경",
            }),
            entriesTransfers: text(
                "Entries and transfers",
                "Einträge und Umbuchungen",
                "Movimientos y transferencias",
                "Opérations et virements",
                "Lançamentos e transferências",
                {
                    it: "Movimenti e trasferimenti",
                    nl: "Transacties en overboekingen",
                    ja: "記録と振替",
                    ko: "기록과 이체",
                }
            ),
            accountsBalances: text(
                "Accounts and balances",
                "Konten und Salden",
                "Cuentas y saldos",
                "Comptes et soldes",
                "Contas e saldos",
                {
                    it: "Conti e saldi",
                    nl: "Rekeningen en saldo's",
                    ja: "口座と残高",
                    ko: "계좌와 잔액",
                }
            ),
            noneStop: text(
                "None of these stop the import",
                "Nichts davon hält den Import auf",
                "Nada de esto detiene la importación",
                "Rien de cela n'arrête l'import",
                "Nada disso impede a importação",
                {
                    it: "Niente di questo blocca l'importazione",
                    nl: "Niets hiervan houdt de import tegen",
                    ja: "どれもインポートを止めません",
                    ko: "어느 것도 가져오기를 막지 않아요",
                }
            ),
            overlapTitle: text(
                "Both have entries from {day}",
                "Beide haben Einträge ab {day}",
                "Ambos tienen movimientos desde {day}",
                "Les deux ont des opérations depuis {day}",
                "Ambos têm lançamentos desde {day}",
                {
                    it: "Entrambi hanno movimenti dal {day}",
                    nl: "Beide hebben transacties vanaf {day}",
                    ja: "{day}以降の記録が両方にあります",
                    ko: "{day}부터 기록이 양쪽에 있어요",
                }
            ),
            railEntries: text("Entries", "Einträge", "Movimientos", "Opérations", "Lançamentos", {
                it: "Movimenti",
                nl: "Transacties",
                ja: "記録",
                ko: "기록",
            }),
            railFirst: text(
                "First entry",
                "Erster Eintrag",
                "Primer movimiento",
                "Première opération",
                "Primeiro lançamento",
                {
                    it: "Primo movimento",
                    nl: "Eerste transactie",
                    ja: "最初の記録",
                    ko: "첫 기록",
                }
            ),
            railSkipped: text(
                "Skipped from {day}",
                "Ab {day} übersprungen",
                "Omitidos desde {day}",
                "Ignorés depuis {day}",
                "Ignorados desde {day}",
                {
                    it: "Saltati dal {day}",
                    nl: "Overgeslagen vanaf {day}",
                    ja: "{day}以降はスキップ",
                    ko: "{day} 이후 건너뜀",
                }
            ),
            rowsInFile: text(
                "Rows in file",
                "Zeilen in der Datei",
                "Filas en el archivo",
                "Lignes du fichier",
                "Linhas no arquivo",
                {
                    it: "Righe nel file",
                    nl: "Rijen in bestand",
                    ja: "ファイル内の行",
                    ko: "파일의 행",
                }
            ),
            thisImport: text("This import", "Dieser Import", "Esta importación", "Cet import", "Esta importação", {
                it: "Questa importazione",
                nl: "Deze import",
                ja: "このインポート",
                ko: "이번 가져오기",
            }),
            whyMatters: text(
                "Why it matters",
                "Warum das zählt",
                "Por qué importa",
                "Pourquoi c'est utile",
                "Por que importa",
                {
                    it: "Perché conta",
                    nl: "Waarom het telt",
                    ja: "大切な理由",
                    ko: "중요한 이유",
                }
            ),
            whyMattersLine: text(
                "Nothing is written until you bring them over, so you can look around first.",
                "Nichts wird geschrieben, bis du es übernimmst. Du kannst dich erst umsehen.",
                "No se escribe nada hasta que lo traigas, así que puedes mirar primero.",
                "Rien n'est écrit tant que vous n'importez pas, vous pouvez d'abord regarder.",
                "Nada é gravado até você trazer, então pode olhar primeiro.",
                {
                    it: "Nulla viene scritto finché non importi, puoi dare prima un'occhiata.",
                    nl: "Er wordt niets geschreven tot je het overbrengt, dus je kunt eerst rondkijken.",
                    ja: "取り込むまで何も書き込まれないので、先に中身を確認できます。",
                    ko: "가져오기 전에는 아무것도 기록되지 않으니 먼저 둘러볼 수 있어요.",
                }
            ),
        },
    },
    key: "dashboard-import-app",
} satisfies Dictionary;

export default dashboardImportApp;
