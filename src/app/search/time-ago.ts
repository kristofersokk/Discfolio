const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

function count(value: number, unit: string) {
    return `${value} ${unit}${value === 1 ? '' : 's'} ago`;
}

/** How long ago an ISO time was, in whole minutes, hours or days. */
export function timeAgo(time: string, now = Date.now()) {
    const age = now - Date.parse(time);
    if (age >= day) return count(Math.floor(age / day), 'day');
    if (age >= hour) return count(Math.floor(age / hour), 'hour');
    if (age >= minute) return count(Math.floor(age / minute), 'minute');
    return 'less than a minute ago';
}
