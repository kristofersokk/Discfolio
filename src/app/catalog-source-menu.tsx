'use client';

import { Menu } from '@base-ui/react/menu';
import { Dialog } from '@base-ui/react/dialog';
import { useRef, useState } from 'react';
import {
    metadataSources,
    sourceLabel,
    type MetadataValues,
} from '../library/metadata';

export function CatalogSourceMenu({
    label,
    actions,
    metadata,
}: {
    label: string;
    actions: { label: string; href: string }[];
    metadata?: { title: string; values: MetadataValues };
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
                <Dialog.Root open={open} onOpenChange={setOpen}>
                    <Dialog.Portal>
                        <Dialog.Backdrop className='format-dialog-backdrop' />
                        <Dialog.Popup
                            className='format-dialog'
                            finalFocus={trigger}
                        >
                            <Dialog.Title>{metadata.title}</Dialog.Title>
                            <table>
                                <thead>
                                    <tr>
                                        <th scope='col'>Field</th>
                                        <th scope='col'>Value</th>
                                        <th scope='col'>Origin</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {Object.entries(metadata.values).flatMap(
                                        ([field, entries]) =>
                                            metadataSources.flatMap(
                                                (source) => {
                                                    const value =
                                                        entries?.[source];
                                                    return value === null ||
                                                        value === undefined
                                                        ? []
                                                        : [
                                                              <tr
                                                                  key={`${field}-${source}`}
                                                              >
                                                                  <th scope='row'>
                                                                      {field}
                                                                  </th>
                                                                  <td>
                                                                      {typeof value ===
                                                                      'string'
                                                                          ? value
                                                                          : JSON.stringify(
                                                                                value,
                                                                            )}
                                                                  </td>
                                                                  <td>
                                                                      {sourceLabel(
                                                                          source,
                                                                      )}
                                                                  </td>
                                                              </tr>,
                                                          ];
                                                },
                                            ),
                                    )}
                                </tbody>
                            </table>
                            <Dialog.Close className='button secondary-button'>
                                Close
                            </Dialog.Close>
                        </Dialog.Popup>
                    </Dialog.Portal>
                </Dialog.Root>
            )}
        </>
    );
}
