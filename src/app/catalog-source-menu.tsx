'use client';

import { Menu } from '@base-ui/react/menu';
import { Dialog } from '@base-ui/react/dialog';
import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import {
    metadataSources,
    getDisplayedMetadataEntry,
    metadataValuesEqual,
    sourceLabel,
    type MetadataValue,
    type MetadataValues,
} from '../library/metadata';
import { DiscogsAttribution } from './discogs-attribution';

export function CatalogSourceMenu({
    label,
    actions,
    metadata,
}: {
    label: string;
    actions: { label: string; href: string }[];
    metadata?: {
        title: string;
        values: MetadataValues;
        displayed?:
            | Readonly<Record<string, MetadataValue | undefined>>
            | undefined;
        discogsUrl?: string | undefined;
    };
}) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    return (
        <>
            <Menu.Root>
                <Menu.Trigger
                    ref={trigger}
                    className='collection-menu-trigger'
                    aria-label={label}
                >
                    <span aria-hidden='true'>⋯</span>
                </Menu.Trigger>
                <Menu.Portal>
                    <Menu.Positioner
                        className='collection-menu-positioner'
                        side='bottom'
                        align='end'
                        sideOffset={6}
                    >
                        <Menu.Popup className='collection-menu'>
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

export function MetadataDialog({
    open,
    onOpenChange,
    finalFocus,
    title,
    values,
    discogsUrl,
    displayed,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    finalFocus: ComponentProps<typeof Dialog.Popup>['finalFocus'];
    title: string;
    values: MetadataValues;
    discogsUrl?: string | undefined;
    displayed?: Readonly<Record<string, MetadataValue | undefined>> | undefined;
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
                                                          {source ===
                                                              'discogs' && (
                                                              <>
                                                                  {' '}
                                                                  <DiscogsAttribution
                                                                      url={
                                                                          discogsUrl
                                                                      }
                                                                  />
                                                              </>
                                                          )}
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
                        </tbody>
                    </table>
                    <Dialog.Close className='button secondary-button'>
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

function formatMetadataValue(field: string, value: MetadataValue): string {
    if (field === 'credits' && Array.isArray(value)) {
        const credits = value.flatMap((credit) =>
            credit &&
            typeof credit === 'object' &&
            !Array.isArray(credit) &&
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
