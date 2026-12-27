'use client';

import { Menu } from '@base-ui/react/menu';
import { Dialog } from '@base-ui/react/dialog';
import { useRef, useState } from 'react';
import { Button } from '@/components/atoms/button';
import { Spinner } from '@/components/atoms/spinner';
import type { ComponentProps, ReactNode } from 'react';
import {
    metadataSources,
    getDisplayedMetadataEntry,
    metadataValuesEqual,
    sourceLabel,
    type MetadataValue,
    type MetadataValues,
} from '@/library/metadata';
import { isRecord } from '@/lib/records';
import {
    NO_BARCODE,
    NO_CATALOG_NUMBER,
    NO_PACKAGING,
    releaseQuality,
    type ReleaseQuality,
} from '@/library/release-details';
import { countLabel } from '@/library/release-presentation';
import { releaseRegionName } from '@/library/release-region';

export function CatalogSourceMenu({
    label,
    actions,
    metadata,
    children,
    disabled = false,
    pending = false,
    triggerRef,
    compact = false,
}: {
    label: string;
    /** `accessibleLabel` names a short `label` in full for screen readers. */
    actions: { label: string; href: string; accessibleLabel?: string }[];
    /** Smaller menu text, for menus with many or long items. */
    compact?: boolean;
    children?: ReactNode;
    disabled?: boolean;
    /**
     * Shows a Spinner in place of the dots while an action chosen from the
     * menu runs. The button stays enabled, so it keeps the focus that the
     * closing menu gives back to it.
     */
    pending?: boolean;
    triggerRef?: ComponentProps<typeof Menu.Trigger>['ref'];
    metadata?: {
        title: string;
        values: MetadataValues;
        displayed?:
            | Readonly<Record<string, MetadataValue | undefined>>
            | undefined;
        /** Fields listed as unknown while no source has a value for them. */
        expected?: readonly string[] | undefined;
    };
}) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    return (
        <>
            <Menu.Root>
                <Menu.Trigger
                    ref={triggerRef ?? trigger}
                    render={
                        <Button
                            variant='ghost'
                            size='icon-lg'
                            aria-label={label}
                            className='collection-menu-trigger data-pending:text-tertiary'
                            data-pending={pending ? '' : undefined}
                        />
                    }
                    aria-label={label}
                    aria-busy={pending || undefined}
                    disabled={disabled}
                >
                    {pending ? <Spinner /> : <span aria-hidden='true'>⋯</span>}
                </Menu.Trigger>
                <Menu.Portal>
                    <Menu.Positioner
                        className='collection-menu-positioner'
                        side='bottom'
                        align='end'
                        sideOffset={6}
                    >
                        <Menu.Popup
                            className={`collection-menu${compact ? ' compact-menu' : ''}`}
                        >
                            {children}
                            {metadata && (
                                <Menu.Item
                                    className='collection-menu-item'
                                    onClick={() => setOpen(true)}
                                >
                                    View metadata
                                </Menu.Item>
                            )}
                            {actions.map((action) => (
                                <Menu.LinkItem
                                    key={action.href}
                                    className='collection-menu-item'
                                    href={action.href}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    closeOnClick
                                    aria-label={action.accessibleLabel}
                                >
                                    {action.label}
                                </Menu.LinkItem>
                            ))}
                        </Menu.Popup>
                    </Menu.Positioner>
                </Menu.Portal>
            </Menu.Root>
            {metadata && (
                <MetadataDialog
                    open={open}
                    onOpenChange={setOpen}
                    finalFocus={trigger}
                    {...metadata}
                />
            )}
        </>
    );
}

/**
 * A menu item that refreshes catalog data. While `refreshing` it is disabled
 * and shows the Spinner by its label, since choosing it closes the menu.
 */
export function RefreshMenuItem({
    label,
    refreshing,
    disabled = false,
    onClick,
}: {
    label: string;
    refreshing: boolean;
    disabled?: boolean;
    onClick: () => void;
}) {
    return (
        <Menu.Item
            className='collection-menu-item'
            disabled={refreshing || disabled}
            onClick={onClick}
        >
            {refreshing ? (
                <span className='inline-flex items-center gap-2'>
                    <Spinner />
                    {label}
                </span>
            ) : (
                label
            )}
        </Menu.Item>
    );
}

export function MetadataDialog({
    open,
    onOpenChange,
    finalFocus,
    title,
    values,
    displayed,
    expected = [],
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    finalFocus: ComponentProps<typeof Dialog.Popup>['finalFocus'];
    title: string;
    values: MetadataValues;
    displayed?: Readonly<Record<string, MetadataValue | undefined>> | undefined;
    expected?: readonly string[] | undefined;
}) {
    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Backdrop className='format-dialog-backdrop' />
                <Dialog.Popup className='format-dialog' finalFocus={finalFocus}>
                    <Dialog.Title>{title}</Dialog.Title>
                    <table className='metadata-table'>
                        <thead>
                            <tr>
                                <th scope='col'>Field</th>
                                <th scope='col'>Value</th>
                                <th scope='col'>Origin</th>
                            </tr>
                        </thead>
                        <tbody>
                            {Object.entries(values).flatMap(
                                ([field, entries]) =>
                                    metadataSources.flatMap((source) => {
                                        const value = entries?.[source];
                                        return value === null ||
                                            value === undefined
                                            ? []
                                            : [
                                                  <tr
                                                      key={`${field}-${source}`}
                                                  >
                                                      <th scope='row'>
                                                          {fieldLabels[field] ??
                                                              field}
                                                      </th>
                                                      <td>
                                                          <span>
                                                              {formatMetadataValue(
                                                                  field,
                                                                  value,
                                                              )}
                                                          </span>
                                                      </td>
                                                      <td>
                                                          <span>
                                                              {sourceLabel(
                                                                  source,
                                                              )}
                                                          </span>
                                                          {displayedSource(
                                                              values,
                                                              field,
                                                              displayed?.[
                                                                  field
                                                              ],
                                                          ) === source && (
                                                              <>
                                                                  {' '}
                                                                  ·{' '}
                                                                  <span>
                                                                      Displayed
                                                                  </span>
                                                              </>
                                                          )}
                                                      </td>
                                                  </tr>,
                                              ];
                                    }),
                            )}
                            {Object.entries(displayed ?? {}).flatMap(
                                ([field, value]) =>
                                    value == null ||
                                    (Array.isArray(value) &&
                                        value.length === 0) ||
                                    displayedSource(values, field, value)
                                        ? []
                                        : [
                                              <tr key={`${field}-displayed`}>
                                                  <th scope='row'>
                                                      {fieldLabels[field] ??
                                                          field}
                                                  </th>
                                                  <td>
                                                      {formatMetadataValue(
                                                          field,
                                                          value,
                                                      )}
                                                  </td>
                                                  <td>
                                                      <span>Unknown</span> ·{' '}
                                                      <span>Displayed</span>
                                                  </td>
                                              </tr>,
                                          ],
                            )}
                            {expected.flatMap((field) =>
                                getDisplayedMetadataEntry(values, field) ||
                                displayed?.[field] != null
                                    ? []
                                    : [
                                          <tr key={`${field}-unknown`}>
                                              <th scope='row'>
                                                  {fieldLabels[field] ?? field}
                                              </th>
                                              <td>Unknown</td>
                                              <td>None</td>
                                          </tr>,
                                      ],
                            )}
                        </tbody>
                    </table>
                    <Dialog.Close
                        render={<Button variant='outline' className='mt-4' />}
                    >
                        Close
                    </Dialog.Close>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

const fieldLabels: Record<string, string> = {
    title: 'Title',
    artist: 'Artist',
    credits: 'Artist credits',
    year: 'Year',
    status: 'Status',
    date: 'Date',
    country: 'Country',
    formats: 'Formats',
    formatDescriptions: 'Original format descriptions',
    notes: 'Release notes',
    vinylSizes: 'Vinyl sizes',
    vinylCount: 'Vinyl count',
    lpCount: 'LP count',
    classifications: 'Classifications',
    discs: 'Discs',
    trackCount: 'Track count',
    packaging: 'Packaging',
    disambiguation: 'Disambiguation',
    barcode: 'Barcode',
    labels: 'Labels',
    releaseEvents: 'Release events',
    quality: 'Data quality',
};

function displayedSource(
    values: MetadataValues,
    field: string,
    displayed: MetadataValue | undefined,
) {
    if (displayed == null) return null;
    const matches: NonNullable<MetadataValues[string]> = {};
    for (const source of metadataSources) {
        const value = values[field]?.[source];
        if (value != null && metadataValuesEqual(value, displayed))
            matches[source] = value;
    }
    return (
        getDisplayedMetadataEntry({ [field]: matches }, field)?.source ?? null
    );
}

function formatDisc(value: MetadataValue, index: number): string | null {
    if (!isRecord(value)) return null;
    const { position, format, title, trackCount } = value;
    const parts = [
        typeof format === 'string' ? format : 'Unknown format',
        ...(typeof title === 'string' ? [title] : []),
        typeof trackCount === 'number'
            ? countLabel(trackCount, 'track')
            : 'track count unknown',
    ];
    return `Disc ${typeof position === 'number' ? position : index + 1}: ${parts.join(', ')}`;
}

function formatLabel(value: MetadataValue): string | null {
    if (!isRecord(value)) return null;
    const { name, catalogNumber } = value;
    const number =
        catalogNumber === NO_CATALOG_NUMBER
            ? 'no catalog number'
            : typeof catalogNumber === 'string'
              ? catalogNumber
              : 'catalog number unknown';
    return `${typeof name === 'string' ? name : 'Unknown label'}, ${number}`;
}

function formatReleaseEvent(value: MetadataValue): string | null {
    if (!isRecord(value)) return null;
    const { country, date } = value;
    return `${
        typeof country === 'string'
            ? (releaseRegionName(country) ?? country)
            : 'Unknown country'
    }, ${typeof date === 'string' ? date : 'date unknown'}`;
}

const qualityLabels: Record<ReleaseQuality, string> = {
    low: 'Low',
    normal: 'Normal',
    high: 'High',
};

function formatMetadataValue(field: string, value: MetadataValue): string {
    const quality = field === 'quality' ? releaseQuality(value) : null;
    if (quality) return qualityLabels[quality];
    if (field === 'barcode' && value === NO_BARCODE) return 'No barcode';
    if (field === 'packaging' && value === NO_PACKAGING) return 'No packaging';
    for (const [listField, format] of [
        ['labels', formatLabel],
        ['releaseEvents', formatReleaseEvent],
    ] as const) {
        if (field !== listField || !Array.isArray(value)) continue;
        const items = value.map(format);
        if (items.every((item) => item !== null)) return items.join('; ');
    }
    if (field === 'discs' && Array.isArray(value)) {
        const discs = value.map(formatDisc);
        if (discs.every((disc) => disc !== null)) return discs.join('; ');
    }
    if (field === 'credits' && Array.isArray(value)) {
        const credits = value.flatMap((credit) =>
            isRecord(credit) &&
            typeof credit.name === 'string' &&
            typeof credit.joinPhrase === 'string'
                ? [`${credit.name}${credit.joinPhrase}`]
                : [],
        );
        if (credits.length === value.length) return credits.join('');
    }
    if (Array.isArray(value) && value.every((item) => typeof item === 'string'))
        return value.join(', ');
    return typeof value === 'string' ? value : JSON.stringify(value);
}
