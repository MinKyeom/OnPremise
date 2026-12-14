"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { fetchVisitStats, recordVisit } from "../../services/api/posts";

// 푸터와 사이드바가 같은 화면을 같이 그려도 경로당 기록은 한 번만 한다.
let recordedPath = "";
let recordVisitPromise = null;

export default function VisitorStats({ className = "" }) {
  const pathname = usePathname() || "/";
  const [stats, setStats] = useState({ today: 0, total: 0 });

  useEffect(() => {
    let mounted = true;

    async function loadStats(pendingRecord) {
      try {
        if (pendingRecord) {
          const recorded = await pendingRecord;
          if (!mounted) return;
          if (recorded?.today != null && recorded?.total != null) {
            setStats({
              today: Number(recorded.today || 0),
              total: Number(recorded.total || 0),
            });
          }
        }

        const data = await fetchVisitStats();
        if (!mounted) return;
        setStats({
          today: Number(data?.today || 0),
          total: Number(data?.total || 0),
        });
      } catch (error) {
        console.error("방문자 통계 로딩 실패:", error);
      }
    }

    const shouldRecord = recordedPath !== pathname;
    if (shouldRecord) {
      recordedPath = pathname;
      recordVisitPromise = recordVisit();
    }
    loadStats(recordVisitPromise);
    const timer = setInterval(() => loadStats(null), 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [pathname]);

  return (
    <div className={className}>
      <span>Today: {stats.today.toLocaleString()}</span>
      <span>Total: {stats.total.toLocaleString()}</span>
    </div>
  );
}
