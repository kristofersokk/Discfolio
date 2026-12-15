export function requestCollectionCountRefresh() {
    window.dispatchEvent(new Event('discfolio:collection-counts-refresh'));
}
