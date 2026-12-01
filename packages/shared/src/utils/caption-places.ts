const advertisedPlaces = /(\d+)\s*(곳|군데|spots?|places?)/i;
// 「1000개 판매」 같은 숫자를 장소 개수로 오인하지 않도록, 목록형 게시물에서 흔한 범위만 장소 개수로 봅니다.
const MAX_ADVERTISED_PLACES = 30;

export function captionPlacesSufficient(caption: string, places: readonly { name: string }[]): boolean {
  if (places.length === 0) return false;
  const count = Number(caption.match(advertisedPlaces)?.[1] ?? 0);
  return count === 0 || count > MAX_ADVERTISED_PLACES || places.length >= count;
}
