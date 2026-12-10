import type { AdminBusinessDetail } from '@/types/index.ts';

import { Panel, PanelHeader } from '../shared/Panel';
import { CopyValueButton, DetailRow } from './DetailRow';
import { displayStamp, displayText } from './format';

type BusinessIdentityCardProps = {
  business: AdminBusinessDetail;
  activeCopyKey: string | null;
  onCopy: (text: string, label: string, key: string) => void;
};

/**
 * Displays core Business identity, registration timestamps, and physical location fields.
 */
export function BusinessIdentityCard({
  business,
  activeCopyKey,
  onCopy,
}: BusinessIdentityCardProps) {
  return (
    <div className='space-y-6'>
      <Panel>
        <PanelHeader
          title='Identity & Registration'
          hint='Core business identifiers, logo metadata, and timestamps.'
        />
        <div className='px-4 py-2'>
          <DetailRow
            label='Business ID'
            action={
              <CopyValueButton
                value={business.id}
                label='Business ID'
                copyKey='business-id'
                activeCopyKey={activeCopyKey}
                onCopy={onCopy}
              />
            }
          >
            <span className='font-mono text-[11px]'>{business.id}</span>
          </DetailRow>
          <DetailRow label='Business Name'>{business.businessName}</DetailRow>
          <DetailRow label='Owner Name'>{displayText(business.ownerName)}</DetailRow>
          <DetailRow
            label='Merchant ID'
            action={
              business.merchantId ? (
                <CopyValueButton
                  value={business.merchantId}
                  label='Merchant ID'
                  copyKey='merchant-id'
                  activeCopyKey={activeCopyKey}
                  onCopy={onCopy}
                />
              ) : undefined
            }
          >
            <span className='font-mono'>{displayText(business.merchantId)}</span>
          </DetailRow>
          <DetailRow label='Business Type'>{displayText(business.businessType)}</DetailRow>
          <DetailRow label='Tax ID (TIN)'>
            <span className='font-mono'>{displayText(business.taxId)}</span>
          </DetailRow>
          <DetailRow label='Logo URL'>
            {business.logoUrl ? (
              <a
                href={business.logoUrl}
                target='_blank'
                rel='noreferrer'
                className='text-primary-600 hover:underline font-mono text-[11px]'
              >
                {business.logoUrl}
              </a>
            ) : (
              '—'
            )}
          </DetailRow>
          <DetailRow label='Logo Public ID'>
            <span className='font-mono text-[11px]'>{displayText(business.logoPublicId)}</span>
          </DetailRow>
          <DetailRow label='Registered'>{displayStamp(business.createdAt)}</DetailRow>
          <DetailRow label='Last Updated'>{displayStamp(business.updatedAt)}</DetailRow>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title='Location' hint='Registered business street address, city, and state.' />
        <div className='px-4 py-2'>
          <DetailRow label='Address'>{displayText(business.address)}</DetailRow>
          <DetailRow label='City'>{displayText(business.city)}</DetailRow>
          <DetailRow label='State'>{displayText(business.state)}</DetailRow>
        </div>
      </Panel>
    </div>
  );
}
