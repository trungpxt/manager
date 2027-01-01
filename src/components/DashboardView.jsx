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
      ? 'text-good'
      : code === 'warning'
      ? 'text-warn'
      : 'text-danger';
  return <span className={`text-xs font-medium ${cls}`}>{label}</span>;
}

export default function DashboardView({
  stats,
  loading,
  period,
  theme = 'light',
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

  const isDark = theme === 'dark';
  const chartColors = {
    grid: isDark ? '#2a373e' : '#d5deda',
    axis: isDark ? '#8a9c9a' : '#586a67',
    axisStrong: isDark ? '#b4c2c0' : '#334442',
    tooltipBg: isDark ? '#212c31' : '#f8faf9',
    tooltipBorder: isDark ? '#314048' : '#cad3cf',
    tooltipText: isDark ? '#dfe7e6' : '#1e2b2a',
    primary: isDark ? '#5592c4' : '#2c628f',
    bonus: isDark ? '#4db388' : '#1e6b52',
    violation: isDark ? '#d96b6b' : '#b23b3b',
  };

  const tooltipStyle = {
    borderRadius: '8px',
    backgroundColor: chartColors.tooltipBg,
    borderColor: chartColors.tooltipBorder,
    color: chartColors.tooltipText,
    fontSize: '12px',
  };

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
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Tổng quan nề nếp {stats?.settings?.className || 'Lớp học'}
          </h1>
          <p className="text-sm text-ink-muted mt-0.5 tabular-nums">
            {stats?.settings?.teacherName || 'Giáo viên chủ nhiệm'} · Năm học{' '}
            {stats?.settings?.schoolYear || '2026 - 2027'} · Điểm TB {periodLabel}:{' '}
            <span className="font-semibold text-ink-secondary">{kpis.averageScore}đ</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenZalo}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover hover:text-ink whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-accent-ink" />
            Copy tin nhắn Zalo
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Demo data banner */}
      {stats?.hasDemoData ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl bg-accent-soft border border-accent-border text-sm">
          <p className="text-ink-secondary">
            Đang hiển thị <span className="font-semibold text-ink">15 học sinh mẫu</span> và
            dữ liệu vi phạm minh họa trong tuần để thầy/cô trải nghiệm ngay biểu đồ.
          </p>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-danger bg-surface border border-danger-border rounded-lg hover:bg-danger-soft whitespace-nowrap shrink-0 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa dữ liệu mẫu
          </button>
        </div>
      ) : !hasStudents && !loading ? (
        <div className="flex flex-col items-center justify-center text-center px-6 py-12 rounded-xl bg-surface border border-line">
          <div className="w-11 h-11 rounded-xl bg-subtle flex items-center justify-center text-ink-muted mb-3">
            <PlusCircle className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-ink">Chưa có danh sách học sinh</h2>
          <p className="text-sm text-ink-muted max-w-md mt-1 mb-5">
            Thầy/cô có thể nhập danh sách lớp từ tệp Excel, dán nhanh từ Google Sheets hoặc khôi
            phục bộ dữ liệu mẫu để xem thử.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoStudents}
              className="px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Nhập danh sách học sinh
            </button>
            <button
              type="button"
              onClick={onRestoreDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Khôi phục dữ liệu mẫu
            </button>
          </div>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-surface rounded-xl border border-line p-3.5 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Tổng sĩ số</p>
          {loading ? (
            <div className="h-8 w-16 bg-subtle rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-ink mt-1.5 tabular-nums font-mono">
              {kpis.totalStudents}
            </p>
          )}
          <p className="text-xs text-ink-muted mt-1.5 tabular-nums">
            Điểm TB: {kpis.averageScore}đ / {stats?.settings?.baseScore ?? 100}đ
          </p>
        </div>

        <div className="bg-surface rounded-xl border border-line p-3.5 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Lượt vi phạm</p>
          {loading ? (
            <div className="h-8 w-16 bg-subtle rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-danger mt-1.5 tabular-nums font-mono">
              {kpis.totalViolations}
            </p>
          )}
          <p className="text-xs text-ink-muted mt-1.5">Trong {periodLabel}</p>
        </div>

        <div className="bg-surface rounded-xl border border-line p-3.5 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Lượt cộng điểm</p>
          {loading ? (
            <div className="h-8 w-16 bg-subtle rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-good mt-1.5 tabular-nums font-mono">
              {kpis.totalBonuses}
            </p>
          )}
          <p className="text-xs text-ink-muted mt-1.5">Trong {periodLabel}</p>
        </div>

        <div className="bg-surface rounded-xl border border-line p-3.5 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Dưới mức cảnh báo</p>
          {loading ? (
            <div className="h-8 w-16 bg-subtle rounded mt-2 animate-pulse" />
          ) : (
            <p className="text-2xl sm:text-3xl font-bold text-warn mt-1.5 tabular-nums font-mono">
              {kpis.belowWarningCount}
            </p>
          )}
          <p className="text-xs text-ink-muted mt-1.5 tabular-nums">
            Học sinh dưới {kpis.warningThreshold} điểm
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      {hasStudents && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Top Violations / Bonuses Bar Chart */}
            <div className="bg-surface rounded-xl border border-line p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    {topChartMode === 'violations'
                      ? 'Top lỗi vi phạm thường gặp'
                      : 'Top hình thức cộng điểm'}
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">Số lượt ghi nhận {periodLabel}</p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-subtle border border-line-soft rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTopChartMode('violations')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      topChartMode === 'violations'
                        ? 'bg-surface-elevated text-danger shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Vi phạm
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopChartMode('bonuses')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      topChartMode === 'bonuses'
                        ? 'bg-surface-elevated text-good shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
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
                    <div className="h-64 flex items-center justify-center text-sm text-ink-muted">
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
                        <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: chartColors.axis }}
                          axisLine={{ stroke: chartColors.grid }}
                          tickLine={{ stroke: chartColors.grid }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={isCompactChart ? 108 : 150}
                          tick={{ fontSize: isCompactChart ? 11 : 12, fill: chartColors.axisStrong }}
                          axisLine={{ stroke: chartColors.grid }}
                          tickLine={false}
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
                          contentStyle={tooltipStyle}
                          itemStyle={{ color: chartColors.tooltipText }}
                          labelStyle={{ color: chartColors.tooltipText, fontWeight: 600 }}
                        />
                        <Bar
                          dataKey="count"
                          fill={isBonusMode ? chartColors.bonus : chartColors.violation}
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
            <div className="bg-surface rounded-xl border border-line p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-ink">So sánh giữa các Tổ</h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {teamMetric === 'averageScore'
                      ? 'Điểm trung bình của từng Tổ'
                      : 'Tổng lượt vi phạm và cộng điểm'}
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-subtle border border-line-soft rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTeamMetric('averageScore')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      teamMetric === 'averageScore'
                        ? 'bg-surface-elevated text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Điểm TB
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamMetric('violations')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      teamMetric === 'violations'
                        ? 'bg-surface-elevated text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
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
                      <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                      <XAxis
                        dataKey="team"
                        tick={{ fontSize: 12, fill: chartColors.axisStrong }}
                        axisLine={{ stroke: chartColors.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 'auto']}
                        tick={{ fontSize: 12, fill: chartColors.axis }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val) => [`${val} điểm`, 'Điểm TB']}
                        contentStyle={tooltipStyle}
                        itemStyle={{ color: chartColors.tooltipText }}
                        labelStyle={{ color: chartColors.tooltipText, fontWeight: 600 }}
                      />
                      <Bar
                        dataKey="averageScore"
                        fill={chartColors.primary}
                        radius={[4, 4, 0, 0]}
                        barSize={38}
                      />
                    </BarChart>
                  ) : (
                    <BarChart
                      data={stats?.teamStats || []}
                      margin={{ top: 8, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                      <XAxis
                        dataKey="team"
                        tick={{ fontSize: 12, fill: chartColors.axisStrong }}
                        axisLine={{ stroke: chartColors.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: chartColors.axis }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        itemStyle={{ color: chartColors.tooltipText }}
                        labelStyle={{ color: chartColors.tooltipText, fontWeight: 600 }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', color: chartColors.axisStrong }} />
                      <Bar
                        dataKey="violations"
                        name="Vi phạm"
                        fill={chartColors.violation}
                        radius={[4, 4, 0, 0]}
                        barSize={24}
                      />
                      <Bar
                        dataKey="bonuses"
                        name="Điểm cộng"
                        fill={chartColors.bonus}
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
          <div className="bg-surface rounded-xl border border-line p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-accent-ink" />
                  Xu hướng theo từng ngày trong tuần
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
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
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 12, fill: chartColors.axisStrong }}
                    axisLine={{ stroke: chartColors.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: chartColors.axis }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: chartColors.tooltipText }}
                    labelStyle={{ color: chartColors.tooltipText, fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: chartColors.axisStrong }} />
                  <Line
                    type="monotone"
                    dataKey="violations"
                    name="Vi phạm"
                    stroke={chartColors.violation}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: chartColors.violation }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="bonuses"
                    name="Điểm cộng"
                    stroke={chartColors.bonus}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: chartColors.bonus }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Leaderboards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Exemplary Students */}
            <div className="bg-surface rounded-xl border border-line overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
                <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Award className="w-4 h-4 text-good" />
                  Học sinh gương mẫu nhất
                </h2>
                <span className="text-xs text-ink-muted">Tối đa {stats?.settings?.baseScore ?? 100}đ</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-medium text-ink-muted border-b border-line-soft">
                      <th className="py-2.5 pl-4 sm:pl-5 pr-2 min-w-[140px]">Họ và tên</th>
                      <th className="py-2.5 px-2 whitespace-nowrap">Tổ</th>
                      <th className="py-2.5 px-2 text-right whitespace-nowrap">Cộng</th>
                      <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right whitespace-nowrap">Điểm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {(stats?.exemplaryStudents || []).map((st, idx) => (
                      <tr key={st.id} className="hover:bg-hover/60 transition-colors">
                        <td className="py-2.5 pl-4 sm:pl-5 pr-2 font-medium text-ink whitespace-nowrap">
                          <span className="text-ink-subtle font-mono text-xs mr-2">{idx + 1}.</span>
                          {st.fullName}
                        </td>
                        <td className="py-2.5 px-2 text-ink-secondary whitespace-nowrap">{st.team}</td>
                        <td className="py-2.5 px-2 text-right text-good font-mono tabular-nums">
                          +{st.bonusPoints}
                        </td>
                        <td className="py-2.5 pl-2 pr-5 text-right font-semibold text-ink font-mono tabular-nums">
                          {st.totalScore}đ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Students Needing Attention */}
            <div className="bg-surface rounded-xl border border-line overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
                <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-warn" />
                  Học sinh cần lưu ý
                </h2>
                <span className="text-xs text-ink-muted">Theo điểm & vi phạm</span>
              </div>
              {stats?.attentionStudents?.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs font-medium text-ink-muted border-b border-line-soft">
                        <th className="py-2.5 pl-4 sm:pl-5 pr-2 min-w-[140px]">Họ và tên</th>
                        <th className="py-2.5 px-2 whitespace-nowrap">Tổ</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Vi phạm</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Điểm</th>
                        <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right whitespace-nowrap">Mức</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-soft">
                      {stats.attentionStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-hover/60 transition-colors">
                          <td className="py-2.5 pl-4 sm:pl-5 pr-2 font-medium text-ink whitespace-nowrap">
                            {st.fullName}
                          </td>
                          <td className="py-2.5 px-2 text-ink-secondary whitespace-nowrap">{st.team}</td>
                          <td className="py-2.5 px-2 text-right text-danger font-mono tabular-nums">
                            {st.violationCount}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-ink font-mono tabular-nums">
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
                <div className="px-5 py-10 text-center text-sm text-good">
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
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmClearOpen(false);
                onClearDemo();
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 dark:hover:bg-red-600 cursor-pointer"
            >
              Xóa dữ liệu mẫu
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary leading-relaxed">
          Hệ thống sẽ xóa 15 học sinh mẫu và toàn bộ lịch sử vi phạm minh họa để thầy/cô bắt đầu
          nhập danh sách lớp thật. Danh mục quy chế điểm vẫn được giữ nguyên.
        </p>
      </Modal>
    </div>
  );
}
