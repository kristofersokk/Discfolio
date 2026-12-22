'use client';

// PROTOTYPE (throwaway) for 13/01: switch looks with ?proto=a|b|c, or
// ?proto=before for the current loading text and label swap.

import { useEffect, useState } from 'react';

export type LoadingProto = 'a' | 'b' | 'c' | 'before';

export function useLoadingProto(): LoadingProto | null {
    const [proto, setProto] = useState<LoadingProto | null>(null);
    useEffect(() => {
        const value = new URLSearchParams(window.location.search).get('proto');
        if (value === 'a' || value === 'b' || value === 'c' || value === 'before')
            setProto(value);
    }, []);
    return proto;
}

export function ProtoSpinner({ look }: { look: 'a' | 'b' | 'c' }) {
    if (look === 'a') return <span className='proto-spinner-ring' aria-hidden='true' />;
    if (look === 'b')
        return (
            <span className='proto-spinner-dots' aria-hidden='true'>
                <span />
                <span />
                <span />
            </span>
        );
    return (
        <span className='proto-spinner-bars' aria-hidden='true'>
            <span />
            <span />
            <span />
        </span>
    );
}

function Block({
    look,
    className,
    index,
}: {
    look: 'a' | 'b' | 'c';
    className: string;
    index: number;
}) {
    return (
        <span
            className={`proto-skeleton proto-skeleton-${look} ${className}`}
            style={{ ['--i' as string]: index }}
        />
    );
}

export function ProtoSkeletonGrid({ look }: { look: 'a' | 'b' | 'c' }) {
    return (
        <div aria-busy='true'>
            <p className='sr-only' role='status'>
                Loading Library...
            </p>
            <ul className='results collection-grid proto-skeleton-grid'>
                {Array.from({ length: 8 }, (_, card) => (
                    <li key={card} aria-hidden='true'>
                        <div className='album-card collection-card'>
                            <Block look={look} className='proto-sk-art' index={card} />
                            <div className='collection-card-details'>
                                <Block
                                    look={look}
                                    className='proto-sk-title'
                                    index={card}
                                />
                                <Block
                                    look={look}
                                    className='proto-sk-line'
                                    index={card}
                                />
                                <span className='proto-sk-divider' />
                                <Block
                                    look={look}
                                    className='proto-sk-edition'
                                    index={card}
                                />
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
