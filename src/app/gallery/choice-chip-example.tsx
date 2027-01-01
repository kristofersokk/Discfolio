'use client';

import { useState } from 'react';
import { ChoiceChip } from '@/components/atoms/choice-chip';

/** The chips hold their state, which the gallery page cannot; one is chosen. */
export function ChoiceChipExample({
    steady = false,
    disabled = false,
}: {
    steady?: boolean;
    disabled?: boolean;
}) {
    const [chosen, setChosen] = useState<readonly string[]>(['Europe']);
    return (
        <div className='flex flex-wrap gap-2 rounded-lg bg-surface p-4'>
            {['Europe', 'Japan'].map((name) => (
                <ChoiceChip
                    key={name}
                    steady={steady}
                    disabled={disabled}
                    pressed={chosen.includes(name)}
                    onPressedChange={(pressed) =>
                        setChosen((current) =>
                            pressed
                                ? [...current, name]
                                : current.filter((other) => other !== name),
                        )
                    }
                >
                    {name}
                </ChoiceChip>
            ))}
        </div>
    );
}
