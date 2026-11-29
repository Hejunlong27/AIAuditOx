/** Audit automation recommendations for AIAuditOx. */

export const recommendationEn = {
  'recommend.heading': 'Recommended',
  'recommend.dailyBrief.title': 'Confirmation and courier tracking',
  'recommend.dailyBrief.description': 'Review outgoing confirmations, delivery status, returned replies, exceptions, and items awaiting follow-up.',
  'recommend.dailyBrief.schedule': 'Weekdays at 09:30',
  'recommend.dailyBrief.prompt': 'Create an audit automation named "Confirmation and courier tracking": every weekday at 09:30, review the current audit project confirmation register and report which confirmations are waiting to be sent, in transit, delivered, returned, undeliverable, or missing a reply. For each exception, identify the client contact, tracking number, last event, required evidence, and next action. Summarize only; do not alter the confirmation register without my confirmation.',
  'recommend.weeklyReview.title': 'Audit document request list',
  'recommend.weeklyReview.description': 'Track outstanding client documents, owners, due dates, reminders, and audit procedures blocked by missing evidence.',
  'recommend.weeklyReview.schedule': 'Weekdays at 17:30',
  'recommend.weeklyReview.prompt': 'Create an audit automation named "Audit document request list": every weekday at 17:30, review the current audit project document request list. Group outstanding items by company, audit area, client owner, due date, and severity; list overdue items, procedures blocked by missing evidence, and the next follow-up action. Do not claim an item was received unless the project database contains the corresponding file.',
  'recommend.issueScan.title': 'Bank statement reconciliation',
  'recommend.issueScan.description': 'Reconcile bank statement activity to the ledger and flag missing, duplicated, or unmatched transactions.',
  'recommend.issueScan.schedule': 'Mondays at 09:30',
  'recommend.issueScan.prompt': 'Create an audit automation named "Bank statement reconciliation": every Monday at 09:30, reconcile the latest bank statements with the ledger for the current audit project. Flag missing statement periods, duplicated transactions, unmatched debits or credits, abnormal counterparties, and balance roll-forward breaks. Every exception must cite the bank account, transaction row, ledger voucher, source page, bbox, and trace_id.',
  'recommend.pluginCompat.title': 'Invoice and sales document matching',
  'recommend.pluginCompat.description': 'Match invoices, sales orders, delivery notes, revenue, and receivables; surface duplicates and gaps.',
  'recommend.pluginCompat.schedule': 'Mondays at 10:30',
  'recommend.pluginCompat.prompt': 'Create an audit automation named "Invoice and sales document matching": every Monday at 10:30, perform a bidirectional match among invoices, sales orders, delivery notes, revenue entries, and receivables for the current audit project. Flag duplicate invoices, missing supporting documents, amount or quantity differences, cut-off issues, and customer-name drift. Preserve document trace_id and evidence coordinates for every finding.',
  'recommend.topicTracking.title': 'Accounts receivable ageing review',
  'recommend.topicTracking.description': 'Review ageing buckets, overdue balances, credit terms, subsequent receipts, and provision signals.',
  'recommend.topicTracking.schedule': 'First workday monthly at 09:00',
  'recommend.topicTracking.prompt': 'Create an audit automation named "Accounts receivable ageing review": on the first workday of each month at 09:00, review accounts receivable ageing for the current audit project. Recalculate buckets from source balances and due dates, identify overdue and credit-term anomalies, compare subsequent receipts, and flag provision or bad-debt evidence that needs follow-up. Show the calculation inputs and differences; never overwrite the client ledger.',
  'recommend.branchCleanup.title': 'Inventory count tracking',
  'recommend.branchCleanup.description': 'Track count plans, assigned locations, count sheets, differences, re-counts, and unresolved inventory exceptions.',
  'recommend.branchCleanup.schedule': 'Three workdays before inventory count',
  'recommend.branchCleanup.prompt': 'Create an audit automation named "Inventory count tracking": three workdays before each inventory count, review the current audit project inventory count plan and report assigned locations, teams, count sheets, high-risk inventory, unresolved differences, re-count requirements, and missing evidence. Do not conclude that inventory exists without a completed count record and review evidence.',
  'recommend.weather.title': 'Subsequent events tracking',
  'recommend.weather.description': 'Track post-period receipts, payments, sales returns, litigation, commitments, and other subsequent events.',
  'recommend.weather.schedule': 'Weekdays at 17:00',
  'recommend.weather.prompt': 'Create an audit automation named "Subsequent events tracking": every weekday at 17:00, review events after the reporting period for the current audit project, including subsequent receipts and payments, sales returns, inventory changes, litigation, guarantees, commitments, financing, and major contracts. Link each event to source evidence and assess whether follow-up or financial statement adjustment may be required. Mark conclusions as pending review.',
  'recommend.workout.title': 'Engagement review actions',
  'recommend.workout.description': 'Collect unresolved review notes, evidence gaps, calculation exceptions, and workpapers awaiting sign-off.',
  'recommend.workout.schedule': 'Fridays at 15:00',
  'recommend.workout.prompt': 'Create an audit automation named "Engagement review actions": every Friday at 15:00, review the current audit project and list unresolved manager or partner review notes, evidence gaps, calculation exceptions, open confirmation differences, workpapers awaiting sign-off, and conclusions that lack sufficient support. Group them by owner and due date, and preserve links to the relevant trace_id and workpaper revision.',
} as const

export const recommendationZh: Record<keyof typeof recommendationEn, string> = {
  'recommend.heading': '推荐',
  'recommend.dailyBrief.title': '函证发函与回函跟踪',
  'recommend.dailyBrief.description': '汇总待发函、运输中、已签收、已回函和异常件，提示今天需要跟进的事项。',
  'recommend.dailyBrief.schedule': '工作日 09:30',
  'recommend.dailyBrief.prompt': '创建一个名为「函证发函与回函跟踪」的审计自动化：每个工作日 09:30 查看当前审计项目的函证台账，列出待发函、已寄出、运输中、已签收、已回函、退件和逾期未回函事项。对每个异常说明被询证方、快递单号、最新物流状态、缺失证据和下一步动作。这里只做汇总，未经我确认不得修改函证台账或对外发送信息。',
  'recommend.weeklyReview.title': '审计资料催收清单',
  'recommend.weeklyReview.description': '跟踪客户尚未提供的资料、责任人、截止日期、催收记录以及被卡住的审计程序。',
  'recommend.weeklyReview.schedule': '工作日 17:30',
  'recommend.weeklyReview.prompt': '创建一个名为「审计资料催收清单」的审计自动化：每个工作日 17:30 查看当前审计项目的资料清单，按公司、审计领域、客户责任人、截止日期和紧急程度汇总未提供事项，列出已逾期、导致程序无法执行以及今天需要再次催收的资料。没有在项目数据库中登记文件的，不得标记为已收到。',
  'recommend.issueScan.title': '银行流水核对',
  'recommend.issueScan.description': '核对银行流水与账面记录，标记缺失期间、重复交易、未匹配借贷方和余额断层。',
  'recommend.issueScan.schedule': '每周一 09:30',
  'recommend.issueScan.prompt': '创建一个名为「银行流水核对」的审计自动化：每周一 09:30，将当前审计项目的最新银行流水与账面记录进行核对，标记流水期间缺失、重复交易、未匹配的借贷方发生额、异常对手方和余额连续性断层。每项异常必须引用银行账号、流水行、账簿凭证、来源页码、bbox 和 trace_id。',
  'recommend.pluginCompat.title': '发票与销售单据勾稽',
  'recommend.pluginCompat.description': '在发票、销售单、发货单、收入与应收之间双向核对，发现重复、缺失和金额差异。',
  'recommend.pluginCompat.schedule': '每周一 10:30',
  'recommend.pluginCompat.prompt': '创建一个名为「发票与销售单据勾稽」的审计自动化：每周一 10:30，对当前审计项目的发票、销售单、发货单、收入凭证和应收账款进行双向核对，标记重复发票、缺失支持性单据、金额或数量差异、跨期事项和客户名称不一致。每项发现都要保留对应文件的 trace_id 和证据坐标。',
  'recommend.topicTracking.title': '应收账款账龄复核',
  'recommend.topicTracking.description': '复算账龄区间、逾期余额、信用期、期后回款和坏账准备迹象。',
  'recommend.topicTracking.schedule': '每月首个工作日 09:00',
  'recommend.topicTracking.prompt': '创建一个名为「应收账款账龄复核」的审计自动化：每月首个工作日 09:00，复核当前审计项目的应收账款账龄。根据源余额和到期日重新计算账龄区间，识别逾期与信用期异常，核对期后回款，并提示需要跟进的坏账准备或减值证据。展示计算输入和差异，不得覆盖客户账套。',
  'recommend.branchCleanup.title': '存货盘点跟踪',
  'recommend.branchCleanup.description': '跟踪盘点计划、地点分工、盘点表、差异、复盘要求和未解决事项。',
  'recommend.branchCleanup.schedule': '盘点前 3 个工作日',
  'recommend.branchCleanup.prompt': '创建一个名为「存货盘点跟踪」的审计自动化：在每次存货盘点前 3 个工作日，检查当前审计项目的盘点计划，汇总盘点地点、人员分工、盘点表、高风险存货、未解决差异、复盘要求和缺失证据。没有完成盘点记录和复核证据时，不得得出存货存在的结论。',
  'recommend.weather.title': '期后事项跟踪',
  'recommend.weather.description': '跟踪期后回款付款、销售退回、诉讼、担保、承诺和重大合同等事项。',
  'recommend.weather.schedule': '工作日 17:00',
  'recommend.weather.prompt': '创建一个名为「期后事项跟踪」的审计自动化：每个工作日 17:00，检查当前审计项目报告期后发生的事项，包括期后回款与付款、销售退回、存货变动、诉讼、担保、承诺、融资和重大合同。将每项事项关联至原始证据，并提示是否需要进一步跟进或考虑财务报表调整。结论必须标记为待复核。',
  'recommend.workout.title': '项目复核待办',
  'recommend.workout.description': '汇总未解决的复核意见、证据缺口、测算异常、函证差异和待签字底稿。',
  'recommend.workout.schedule': '周五 15:00',
  'recommend.workout.prompt': '创建一个名为「项目复核待办」的审计自动化：每周五 15:00 检查当前审计项目，列出未解决的经理或合伙人复核意见、证据缺口、测算异常、函证差异、待复核签字底稿，以及依据不足的审计结论。按责任人和截止日期分组，并保留对应 trace_id 与底稿修订记录的链接。',
}

export const recommendationJa: Record<keyof typeof recommendationEn, string> = recommendationEn

export const recommendationEs: Record<keyof typeof recommendationEn, string> = recommendationEn

export const recommendationFr: Record<keyof typeof recommendationEn, string> = recommendationEn

export const recommendationDe: Record<keyof typeof recommendationEn, string> = recommendationEn

export const recommendationRu: Record<keyof typeof recommendationEn, string> = recommendationEn

export const recommendationPt: Record<keyof typeof recommendationEn, string> = recommendationEn
