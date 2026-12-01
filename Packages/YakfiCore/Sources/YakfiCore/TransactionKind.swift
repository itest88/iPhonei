import Foundation

/// The type of a money movement, as detected from a bank SMS or chosen manually.
public enum TransactionKind: String, Codable, CaseIterable, Sendable {
    /// Point-of-sale, online or Apple Pay purchase.
    case purchase
    /// Money returned to the user (refund, reversal).
    case refund
    /// Money received: salary, incoming transfer, deposit.
    case incoming
    /// Money sent to another person or account.
    case outgoingTransfer
    /// ATM cash withdrawal.
    case withdrawal
    /// Paying off a credit card. Not spending: the purchases were already counted.
    case cardPayment
    /// Moving money into a wallet (STC Pay, urpay...). Not spending.
    case walletTopUp
    /// Bill payment (SADAD). Not counted as daily spending: bills are budgeted as commitments.
    case billPayment
    /// Moving money into investments. Not spending.
    case investment

    /// Whether this movement reduces the daily spending allowance.
    public var countsAsSpending: Bool {
        switch self {
        case .purchase, .outgoingTransfer, .withdrawal: return true
        case .refund, .incoming, .cardPayment, .walletTopUp, .billPayment, .investment: return false
        }
    }

    /// Whether this movement adds money back to the cycle budget.
    public var addsToBudget: Bool {
        self == .refund || self == .incoming
    }

    public var arabicTitle: String {
        switch self {
        case .purchase: return "شراء"
        case .refund: return "استرداد"
        case .incoming: return "وارد"
        case .outgoingTransfer: return "تحويل صادر"
        case .withdrawal: return "سحب نقدي"
        case .cardPayment: return "سداد بطاقة"
        case .walletTopUp: return "شحن محفظة"
        case .billPayment: return "سداد فاتورة"
        case .investment: return "استثمار"
        }
    }

    public var symbolName: String {
        switch self {
        case .purchase: return "cart"
        case .refund: return "arrow.uturn.backward.circle"
        case .incoming: return "arrow.down.circle"
        case .outgoingTransfer: return "arrow.up.circle"
        case .withdrawal: return "banknote"
        case .cardPayment: return "creditcard"
        case .walletTopUp: return "wallet.pass"
        case .billPayment: return "doc.text"
        case .investment: return "chart.line.uptrend.xyaxis"
        }
    }
}
