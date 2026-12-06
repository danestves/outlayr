import * as Schema from "effect/Schema";

// Binance sends amounts as decimal strings; keeping them exact is what lets the normalizer round once.
export const DecimalString = Schema.String.check(Schema.isPattern(/^-?\d+(?:\.\d+)?$/));
export type DecimalString = typeof DecimalString.Type;

const NumericCode = Schema.Union([Schema.String, Schema.Number]);

export const ApiRestrictions = Schema.Struct({
    createTime: Schema.optional(Schema.Number),
    enableFixApiTrade: Schema.Boolean,
    enableFixReadOnly: Schema.Boolean,
    enableFutures: Schema.Boolean,
    enableInternalTransfer: Schema.Boolean,
    enableMargin: Schema.Boolean,
    enablePortfolioMarginTrading: Schema.Boolean,
    enableReading: Schema.Boolean,
    enableSpotAndMarginTrading: Schema.Boolean,
    enableVanillaOptions: Schema.Boolean,
    enableWithdrawals: Schema.Boolean,
    ipRestrict: Schema.Boolean,
    permitsUniversalTransfer: Schema.Boolean,
});
export type ApiRestrictions = typeof ApiRestrictions.Type;

export const SpotBalance = Schema.Struct({
    asset: Schema.String,
    free: DecimalString,
    locked: DecimalString,
});
export type SpotBalance = typeof SpotBalance.Type;

export const BinanceAccount = Schema.Struct({
    accountType: Schema.optional(Schema.String),
    balances: Schema.Array(SpotBalance),
    uid: Schema.Number,
});
export type BinanceAccount = typeof BinanceAccount.Type;

export const FundingAsset = Schema.Struct({
    asset: Schema.String,
    free: DecimalString,
    freeze: Schema.optional(DecimalString),
    locked: DecimalString,
    withdrawing: Schema.optional(DecimalString),
});
export type FundingAsset = typeof FundingAsset.Type;

export const P2POrder = Schema.Struct({
    amount: DecimalString,
    asset: Schema.String,
    // Older orders report the commission here when they report no takerCommission.
    commission: Schema.optional(DecimalString),
    createTime: Schema.Number,
    fiatSymbol: Schema.String,
    orderNumber: Schema.String,
    orderStatus: Schema.String,
    payMethodName: Schema.optional(Schema.String),
    takerCommission: Schema.optional(DecimalString),
    totalPrice: DecimalString,
    tradeType: Schema.Literals(["BUY", "SELL"]),
});
export type P2POrder = typeof P2POrder.Type;

export const P2PResponse = Schema.Struct({
    code: Schema.optional(NumericCode),
    data: Schema.Array(P2POrder),
    message: Schema.optional(Schema.String),
    success: Schema.optional(Schema.Boolean),
    total: Schema.optional(Schema.Number),
});
export type P2PResponse = typeof P2PResponse.Type;

export const PayParty = Schema.Struct({
    name: Schema.optional(Schema.String),
});
export type PayParty = typeof PayParty.Type;

export const PayFundsDetail = Schema.Struct({
    amount: DecimalString,
    currency: Schema.String,
});
export type PayFundsDetail = typeof PayFundsDetail.Type;

export const PayTransaction = Schema.Struct({
    amount: DecimalString,
    currency: Schema.String,
    fundsDetail: Schema.optional(Schema.Array(PayFundsDetail)),
    note: Schema.optional(Schema.String),
    orderType: Schema.optional(Schema.String),
    payerInfo: Schema.optional(PayParty),
    receiverInfo: Schema.optional(PayParty),
    totalPaymentFee: Schema.optional(DecimalString),
    transactionId: Schema.String,
    transactionTime: Schema.Number,
});
export type PayTransaction = typeof PayTransaction.Type;

export const PayResponse = Schema.Struct({
    code: Schema.optional(NumericCode),
    data: Schema.Array(PayTransaction),
    message: Schema.optional(Schema.String),
    success: Schema.optional(Schema.Boolean),
});
export type PayResponse = typeof PayResponse.Type;

export const Deposit = Schema.Struct({
    amount: DecimalString,
    coin: Schema.String,
    completeTime: Schema.optional(Schema.Number),
    id: Schema.String,
    insertTime: Schema.Number,
    network: Schema.String,
    status: Schema.Number,
});
export type Deposit = typeof Deposit.Type;

export const DepositsResponse = Schema.Array(Deposit);
export type DepositsResponse = typeof DepositsResponse.Type;

export const Withdrawal = Schema.Struct({
    amount: DecimalString,
    applyTime: Schema.String,
    coin: Schema.String,
    completeTime: Schema.optional(Schema.String),
    id: Schema.String,
    // Old withdrawals predate the network field.
    network: Schema.optional(Schema.String),
    status: Schema.Number,
    transactionFee: Schema.optional(DecimalString),
});
export type Withdrawal = typeof Withdrawal.Type;

export const WithdrawalsResponse = Schema.Array(Withdrawal);
export type WithdrawalsResponse = typeof WithdrawalsResponse.Type;

export const FiatPayment = Schema.Struct({
    createTime: Schema.Number,
    cryptoCurrency: Schema.String,
    fiatCurrency: Schema.String,
    obtainAmount: DecimalString,
    orderNo: Schema.String,
    sourceAmount: DecimalString,
    status: Schema.String,
    updateTime: Schema.optional(Schema.Number),
});
export type FiatPayment = typeof FiatPayment.Type;

export const FiatPaymentsResponse = Schema.Struct({
    code: Schema.optional(NumericCode),
    data: Schema.optional(Schema.Array(FiatPayment)),
    message: Schema.optional(Schema.String),
    success: Schema.optional(Schema.Boolean),
    total: Schema.optional(Schema.Number),
});
export type FiatPaymentsResponse = typeof FiatPaymentsResponse.Type;

export const ErrorBody = Schema.Struct({
    code: Schema.Number,
    msg: Schema.String,
});
export type ErrorBody = typeof ErrorBody.Type;

export const decodeApiRestrictions = Schema.decodeUnknownOption(ApiRestrictions);
export const decodeBinanceAccount = Schema.decodeUnknownOption(BinanceAccount);
export const decodeFundingAssets = Schema.decodeUnknownOption(Schema.Array(FundingAsset));
export const decodeP2PResponse = Schema.decodeUnknownOption(P2PResponse);
export const decodePayResponse = Schema.decodeUnknownOption(PayResponse);
export const decodeDeposits = Schema.decodeUnknownOption(DepositsResponse);
export const decodeWithdrawals = Schema.decodeUnknownOption(WithdrawalsResponse);
export const decodeFiatPayments = Schema.decodeUnknownOption(FiatPaymentsResponse);
export const decodeErrorBody = Schema.decodeUnknownOption(ErrorBody);
