import { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  Download,
  MessageSquare,
  Trash2,
  RotateCcw,
  PlusCircle,
  AlertTriangle,
  Award,
  TrendingUp,
} from 'lucide-react';
import Modal from './Modal.jsx';

function StatusLabel({ code, label }) {
  const cls =
    code === 'good'
      ? 'text-emerald-700'
      : code === 'warning'
      ? 'text-amber-700'
      : 'text-red-700';
  return <span className={`text-xs font-medium ${cls}`}>{label}</span>;
}

export default function DashboardView({
  stats,
  loading,
  period,
  onClearDemo,
  onRestoreDemo,
  onOpenZalo,
  onExportExcel,
  onGoQuickLog,
  onGoStudents,
}) {
  const [teamMetric, setTeamMetric] = useState('averageScore');
  const [topChartMode, setTopChartMode] = useState('violations');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isCompactChart, setIsCompactChart] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 520 : false
  );

  useEffect(() => {
    const onResize = () => setIsCompactChart(window.innerWidth < 520);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const kpis = stats?.kpis || {
    totalStudents: 0,
    totalViolations: 0,
    totalBonuses: 0,
    belowWarningCount: 0,
    averageScore: 100,
    warningThreshold: 90,
  };

  const periodLabel =
    period === 'week'
      ? 'tuần này'
      : period === 'month'
      ? 'tháng này'
      : period === 'semester'
      ? 'học kỳ này'
      : 'toàn bộ';

  const hasStudents = kpis.totalStudents > 0;

  return (
    <div className="space-y-6">
      {/* Contextual header & actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Tổng quan nề nếp {stats?.settings?.className || 'Lớp học'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {stats?.settings?.teacherName || 'Giáo viên chủ nhiệm'} · Năm học{' '}
            {stats?.settings?.schoolYear || '2026 - 2027'} · Điểm TB {periodLabel}:{' '}
            <span className="font-semibold text-slate-800">{kpis.averageScore}đ</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenZalo}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-blue-600" />
            Copy tin nhắn Zalo
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Demo data banner (subtle hairline, no thick left accent border) */}
      {stats?.hasDemoData ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-sm">
          <p className="text-slate-700">
            Đang hiển thị <span className="font-semibold text-slate-900">15 học sinh mẫu</span> và
            dữ liệu vi phạm minh họa trong tuần để thầy/cô trải nghiệm ngay biểu đồ.
          </p>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap shrink-0 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa dữ liệu mẫu
          </button>
        </div>
      ) : !hasStudents && !loading ? (
        <div className="flex flex-col items-center justify-center text-center px-6 py-12 rounded-xl bg-white border border-slate-200">
          <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 mb-3">
            <PlusCircle className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">Chưa có danh sách học sinh</h2>
          <p className="text-sm text-slate-500 max-w-md mt-1 mb-5">
            Thầy/cô có thể nhập danh sách lớp từ tệp Excel, dán nhanh từ Google Sheets hoặc khôi
            phục bộ dữ liệu mẫu để xem thử.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoStudents}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Nhập danh sách học sinh
            </button>
            <button
              type="button"
              onClick={onRestoreDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Khôi phục dữ liệu mẫu
            </button>
          </div>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Tổng sĩ số</p>
          {loading ? (
            <div className="h-8 w-16 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 tabular-nums font-mono">
              {kpis.totalStudents}
            </p>
          )}
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            Điểm TB: {kpis.averageScore}đ / {stats?.settings?.baseScore ?? 100}đ
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Lượt vi phạm</p>
          {loading ? (
            <div className="h-8 w-16 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-red-600 mt-1.5 tabular-nums font-mono">
              {kpis.totalViolations}
            </p>
          )}
          <p className="text-xs text-slate-500 mt-1.5">Trong {periodLabel}</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Lượt cộng điểm</p>
          {loading ? (
            <div className="h-8 w-16 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-emerald-600 mt-1.5 tabular-nums font-mono">
              {kpis.totalBonuses}
            </p>
          )}
          <p className="text-xs text-slate-500 mt-1.5">Trong {periodLabel}</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Dưới mức cảnh báo</p>
          {loading ? (
            <div className="h-8 w-16 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-amber-600 mt-1.5 tabular-nums font-mono">
              {kpis.belowWarningCount}
            </p>
          )}
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            Học sinh dưới {kpis.warningThreshold} điểm
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      {hasStudents && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Top Violations / Bonuses Bar Chart */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {topChartMode === 'violations'
                      ? 'Top lỗi vi phạm thường gặp'
                      : 'Top hình thức cộng điểm'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Số lượt ghi nhận {periodLabel}</p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTopChartMode('violations')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      topChartMode === 'violations'
                        ? 'bg-white text-red-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Vi phạm
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopChartMode('bonuses')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      topChartMode === 'bonuses'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Điểm cộng
                  </button>
                </div>
              </div>
              {(() => {
                const chartData =
                  topChartMode === 'violations' ? stats?.topViolations || [] : stats?.topBonuses || [];
                const isBonusMode = topChartMode === 'bonuses';
                if (chartData.length === 0) {
                  return (
                    <div className="h-64 flex items-center justify-center text-sm text-slate-500">
                      {isBonusMode
                        ? `Chưa có lượt cộng điểm nào trong ${periodLabel}.`
                        : `Chưa có lượt vi phạm nào trong ${periodLabel}.`}
                    </div>
                  );
                }
                return (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        layout="vertical"
                        margin={{ top: 4, right: 14, left: 0, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={isCompactChart ? 108 : 150}
                          tick={{ fontSize: isCompactChart ? 11 : 12, fill: '#334155' }}
                          tickFormatter={(val) => {
                            const s = String(val || '');
                            const maxLen = isCompactChart ? 14 : 22;
                            return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
                          }}
                        />
                        <Tooltip
                          formatter={(val) => [
                            `${val} lượt`,
                            isBonusMode ? 'Số lần cộng điểm' : 'Số lần vi phạm',
                          ]}
                          contentStyle={{
                            borderRadius: '8px',
                            borderColor: '#e2e8f0',
                            fontSize: '12px',
                          }}
                        />
                        <Bar
                          dataKey="count"
                          fill={isBonusMode ? '#059669' : '#dc2626'}
                          radius={[0, 4, 4, 0]}
                          barSize={22}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                );
              })()}
            </div>

            {/* Team Comparison Chart */}
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">So sánh giữa các Tổ</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {teamMetric === 'averageScore'
                      ? 'Điểm trung bình của từng Tổ'
                      : 'Tổng lượt vi phạm và cộng điểm'}
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTeamMetric('averageScore')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      teamMetric === 'averageScore'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Điểm TB
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamMetric('violations')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      teamMetric === 'violations'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Lượt ghi nhận
                  </button>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {teamMetric === 'averageScore' ? (
                    <BarChart
                      data={stats?.teamStats || []}
                      margin={{ top: 8, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="team" tick={{ fontSize: 12, fill: '#334155' }} />
                      <YAxis
                        domain={[0, 'auto']}
                        tick={{ fontSize: 12, fill: '#64748b' }}
                      />
                      <Tooltip
                        formatter={(val) => [`${val} điểm`, 'Điểm TB']}
                        contentStyle={{
                          borderRadius: '8px',
                          borderColor: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="averageScore"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                        barSize={38}
                      />
                    </BarChart>
                  ) : (
                    <BarChart
                      data={stats?.teamStats || []}
                      margin={{ top: 8, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="team" tick={{ fontSize: 12, fill: '#334155' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          borderColor: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="violations"
                        name="Vi phạm"
                        fill="#dc2626"
                        radius={[4, 4, 0, 0]}
                        barSize={24}
                      />
                      <Bar
                        dataKey="bonuses"
                        name="Điểm cộng"
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                        barSize={24}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Weekly Trend Line Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  Xu hướng theo từng ngày trong tuần
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Theo dõi biến động lượt vi phạm và khen thưởng từ Thứ 2 đến Chủ nhật
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={stats?.dailyTrend || []}
                  margin={{ top: 8, right: 20, left: -8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="violations"
                    name="Vi phạm"
                    stroke="#dc2626"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#dc2626' }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="bonuses"
                    name="Điểm cộng"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#059669' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Leaderboards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Exemplary Students */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-600" />
                  Học sinh gương mẫu nhất
                </h2>
                <span className="text-xs text-slate-500">Tối đa {stats?.settings?.baseScore ?? 100}đ</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-medium text-slate-500 border-b border-slate-100">
                      <th className="py-2.5 pl-4 sm:pl-5 pr-2 min-w-[140px]">Họ và tên</th>
                      <th className="py-2.5 px-2 whitespace-nowrap">Tổ</th>
                      <th className="py-2.5 px-2 text-right whitespace-nowrap">Cộng</th>
                      <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right whitespace-nowrap">Điểm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(stats?.exemplaryStudents || []).map((st, idx) => (
                      <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 pl-4 sm:pl-5 pr-2 font-medium text-slate-900 whitespace-nowrap">
                          <span className="text-slate-400 font-mono text-xs mr-2">{idx + 1}.</span>
                          {st.fullName}
                        </td>
                        <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">{st.team}</td>
                        <td className="py-2.5 px-2 text-right text-emerald-700 font-mono tabular-nums">
                          +{st.bonusPoints}
                        </td>
                        <td className="py-2.5 pl-2 pr-5 text-right font-semibold text-slate-900 font-mono tabular-nums">
                          {st.totalScore}đ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Students Needing Attention */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Học sinh cần lưu ý
                </h2>
                <span className="text-xs text-slate-500">Theo điểm & vi phạm</span>
              </div>
              {stats?.attentionStudents?.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs font-medium text-slate-500 border-b border-slate-100">
                        <th className="py-2.5 pl-4 sm:pl-5 pr-2 min-w-[140px]">Họ và tên</th>
                        <th className="py-2.5 px-2 whitespace-nowrap">Tổ</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Vi phạm</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Điểm</th>
                        <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right whitespace-nowrap">Mức</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.attentionStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 pl-4 sm:pl-5 pr-2 font-medium text-slate-900 whitespace-nowrap">
                            {st.fullName}
                          </td>
                          <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">{st.team}</td>
                          <td className="py-2.5 px-2 text-right text-red-600 font-mono tabular-nums">
                            {st.violationCount}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-slate-900 font-mono tabular-nums">
                            {st.totalScore}đ
                          </td>
                          <td className="py-2.5 pl-2 pr-5 text-right whitespace-nowrap">
                            <StatusLabel code={st.statusCode} label={st.statusLabel} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="px-5 py-10 text-center text-sm text-emerald-700">
                  Cả lớp giữ nề nếp rất tốt, chưa có học sinh nào bị trừ điểm.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Confirm clear demo data modal */}
      <Modal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Xác nhận xóa dữ liệu mẫu"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmClearOpen(false);
                onClearDemo();
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
            >
              Xóa dữ liệu mẫu
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Hệ thống sẽ xóa 15 học sinh mẫu và toàn bộ lịch sử vi phạm minh họa để thầy/cô bắt đầu
          nhập danh sách lớp thật. Danh mục quy chế điểm vẫn được giữ nguyên.
        </p>
      </Modal>
    </div>
  );
}
