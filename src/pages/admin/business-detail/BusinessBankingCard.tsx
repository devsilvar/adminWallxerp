import type { AdminBusinessDetail } from '@/types/index.ts';

import { Panel, PanelHeader } from '../shared/Panel';
import StatusPill from '../shared/StatusPill';
import { CopyValueButton, DetailRow } from './DetailRow';
import { displayStamp, displayText } from './format';

type BusinessBankingCardProps = {
  business: AdminBusinessDetail;
  activeCopyKey: string | null;
  onCopy: (text: string, label: string, key: string) => void;
};

/**
 * Displays Dedicated Virtual Account (DVA), Paystack settlement bank, and payout lock fields.
 */
export function BusinessBankingCard({
  business,
  activeCopyKey,
  onCopy,
}: BusinessBankingCardProps) {
  return (
    <div className='space-y-6'>
      <Panel>
        <PanelHeader
          title='Dedicated Virtual Account (DVA)'
          hint='Paystack customer identifier, assigned collection account, and failure diagnostics.'
        />
        <div className='px-4 py-2'>
          <DetailRow
            label='Virtual Account Number'
            action={
              business.virtualAccountNumber ? (
                <CopyValueButton
                  value={business.virtualAccountNumber}
                  label='Virtual Account Number'
                  copyKey='dva-number'
                  activeCopyKey={activeCopyKey}
                  onCopy={onCopy}
                />
              ) : undefined
            }
          >
            <span className='font-mono'>{displayText(business.virtualAccountNumber)}</span>
          </DetailRow>
          <DetailRow label='Virtual Account Bank'>{displayText(business.virtualAccountBank)}</DetailRow>
          <DetailRow
            label='Paystack Customer Code'
            action={
              business.paystackCustomerCode ? (
                <CopyValueButton
                  value={business.paystackCustomerCode}
                  label='Paystack Customer Code'
                  copyKey='paystack-customer'
                  activeCopyKey={activeCopyKey}
                  onCopy={onCopy}
                />
              ) : undefined
            }
          >
            <span className='font-mono text-[11px]'>{displayText(business.paystackCustomerCode)}</span>
          </DetailRow>
          <DetailRow label='DVA Failure Reason'>{displayText(business.dvaFailureReason)}</DetailRow>
          <DetailRow label='DVA Failed At'>{displayStamp(business.dvaFailedAt)}</DetailRow>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title='Settlement & Payout Lock'
          hint='Commercial settlement account details, auto-split flag, and payout-change permit.'
        />
        <div className='px-4 py-2'>
          <DetailRow label='Settlement Bank Name'>{displayText(business.settlementBankName)}</DetailRow>
          <DetailRow label='Settlement Bank Code'>
            <span className='font-mono'>{displayText(business.settlementBankCode)}</span>
          </DetailRow>
          <DetailRow
            label='Settlement Account Number'
            action={
              business.settlementAccountNumber ? (
                <CopyValueButton
                  value={business.settlementAccountNumber}
                  label='Settlement Account Number'
                  copyKey='settlement-account'
                  activeCopyKey={activeCopyKey}
                  onCopy={onCopy}
                />
              ) : undefined
            }
          >
            <span className='font-mono'>{displayText(business.settlementAccountNumber)}</span>
          </DetailRow>
          <DetailRow label='Settlement Account Name'>{displayText(business.settlementAccountName)}</DetailRow>
          <DetailRow
            label='Paystack Subaccount Code'
            action={
              business.paystackSubaccountCode ? (
                <CopyValueButton
                  value={business.paystackSubaccountCode}
                  label='Paystack Subaccount Code'
                  copyKey='paystack-subaccount'
                  activeCopyKey={activeCopyKey}
                  onCopy={onCopy}
                />
              ) : undefined
            }
          >
            <span className='font-mono text-[11px]'>{displayText(business.paystackSubaccountCode)}</span>
          </DetailRow>
          <DetailRow label='Settlement Connected At'>{displayStamp(business.settlementConnectedAt)}</DetailRow>
          <DetailRow label='Auto-Split Enabled'>
            <StatusPill tone={business.autoSplitEnabled ? 'success' : 'neutral'}>
              {business.autoSplitEnabled ? 'Enabled' : 'Disabled'}
            </StatusPill>
          </DetailRow>
          <DetailRow label='Payout Change Permitted'>
            <StatusPill tone={business.payoutChangePermitted ? 'warning' : 'neutral'}>
              {business.payoutChangePermitted ? 'Permitted' : 'Locked'}
            </StatusPill>
          </DetailRow>
          <DetailRow label='Payout Permit Granted At'>{displayStamp(business.payoutChangePermittedAt)}</DetailRow>
          <DetailRow label='Payout Permit Granted By'>
            <span className='font-mono text-[11px]'>{displayText(business.payoutChangePermittedBy)}</span>
          </DetailRow>
          <DetailRow label='Payout Permit Used At'>{displayStamp(business.payoutChangeUsedAt)}</DetailRow>
        </div>
      </Panel>
    </div>
  );
}
