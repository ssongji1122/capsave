import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-text-primary">
      <div className="w-full max-w-sm text-center">
        <h1 className="text-xl font-bold">페이지를 찾을 수 없습니다</h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          주소가 바뀌었거나 삭제된 페이지입니다.
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/dashboard" className="rounded-xl bg-primary px-6 py-2.5 font-semibold text-black">
            보관함으로
          </Link>
        </div>
      </div>
    </div>
  );
}
