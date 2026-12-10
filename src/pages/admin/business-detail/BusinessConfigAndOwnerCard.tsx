import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';

import type { AdminBusinessDetail } from '@/types/index.ts';

import { formatCount, formatDate, formatNaira } from '../shared/format';
import { Panel, PanelHeader } from '../shared/Panel';
import StatusPill from '../shared/StatusPill';
import { CopyValueButton, DetailRow } from './DetailRow';
import { displayStamp, displayText } from './format';

type BusinessConfigAndOwnerCardProps = {
  business: AdminBusinessDetail;
  activeCopyKey: string | null;
  onCopy: (text: string, label: string, key: string) => void;
};

function formatPercent(value: number): string {
  return `${Number(value).toFixed(2)}%`;
}

/**
 * Displays the owning user link card, fees/tax/voucher configuration, and tax profile state.
 */
export function BusinessConfigAndOwnerCard({
  business,
  activeCopyKey,
  onCopy,
}: BusinessConfigAndOwnerCardProps) {
  const { user, taxProfile } = business;

  return (
    <div className='space-y-6'>
      <Panel>
        <PanelHeader
          title='Owning Account'
          hint='User account that owns and administers this business.'
          actions={
            user?.id ? (
              <Link
                to={`/admin/users/${user.id}`}
                className='inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 hover:underline'
              >
                <span>Open Owner</span>
                <ExternalLink className='h-3 w-3' />
              </Link>
            ) : undefined
          }
        />
        <div className='px-4 py-2'>
          <DetailRow
            label='Owner User ID'
            action={
              <CopyValueButton
                value={business.userId}
                label='Owner User ID'
                copyKey='owner-user-id'
                activeCopyKey={activeCopyKey}
                onCopy={onCopy}
              />
            }
          >
            <span className='font-mono text-[11px]'>{business.userId}</span>
          </DetailRow>
          <DetailRow label='Owner Full Name'>{displayText(user?.fullName)}</DetailRow>
          <DetailRow label='Owner Email'>
            {user?.email ? (
              <Link to={`/admin/users/${user.id}`} className='text-primary-600 hover:underline font-semibold'>
                {user.email}
              </Link>
            ) : (
              '—'
            )}
          </DetailRow>
          <DetailRow label='Owner Phone'>
            <span className='font-mono'>{displayText(user?.phone)}</span>
          </DetailRow>
          <DetailRow label='Owner Status'>
            <StatusPill tone={user?.isActive ? 'success' : 'danger'}>
              {user?.isActive ? 'Owner active' : 'Owner inactive'}
            </StatusPill>
          </DetailRow>
          <DetailRow label='Email Verification'>
            <StatusPill tone={user?.isVerified ? 'success' : 'warning'}>
              {user?.isVerified ? 'Verified' : 'Unverified'}
            </StatusPill>
          </DetailRow>
          <DetailRow label='Account Joined'>{user?.createdAt ? formatDate(user.createdAt) : '—'}</DetailRow>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title='Fees, Tax & Voucher Config'
          hint='Platform commission, split rules, reminder schedule, and voucher settings.'
        />
        <div className='px-4 py-2'>
          <DetailRow label='Platform Commission'>
            <span className='font-mono'>{formatPercent(business.platformCommissionPct)}</span>
          </DetailRow>
          <DetailRow label='Tax Split Percentage'>
            <span className='font-mono'>{formatPercent(business.taxSplitPercentage)}</span>
          </DetailRow>
          <DetailRow label='Default Profit Margin'>
            <span className='font-mono'>{formatPercent(business.defaultProfitMargin)}</span>
          </DetailRow>
          <DetailRow label='Tax Reminder Day'>Day {business.taxReminderDay} of month</DetailRow>
          <DetailRow label='Voucher Bonus'>
            <span className='font-mono'>{formatPercent(business.voucherBonusPct)}</span>
          </DetailRow>
          <DetailRow label='Voucher Adjustment Threshold'>
            <span className='font-mono'>{formatNaira(business.voucherAdjustmentThreshold)}</span>
          </DetailRow>
          <DetailRow label='Marketplace Slot Allowance'>
            <span className='font-mono'>{formatCount(business.marketplaceSlotAllowance)}</span>
          </DetailRow>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title='Tax Profile' hint='Onboarding tax quiz completion and manual review flags.' />
        <div className='px-4 py-2'>
          {!taxProfile ? (
            <DetailRow label='Status'>
              <StatusPill tone='neutral'>Not completed</StatusPill>
            </DetailRow>
          ) : (
            <>
              <DetailRow label='Completed At'>
                {taxProfile.completedAt ? displayStamp(taxProfile.completedAt) : 'Not completed'}
              </DetailRow>
              <DetailRow label='Manual Review'>
                <StatusPill tone={taxProfile.needsManualReview ? 'warning' : 'success'}>
                  {taxProfile.needsManualReview ? 'Needs manual review' : 'Clear'}
                </StatusPill>
              </DetailRow>
              <DetailRow label='Review Reasons'>
                {taxProfile.reviewReasons.length > 0 ? taxProfile.reviewReasons.join(', ') : '—'}
              </DetailRow>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
