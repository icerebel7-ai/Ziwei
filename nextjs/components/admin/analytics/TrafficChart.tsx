'use client'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AnalyticsDailyRow } from '@/api/admin'
import { axisStyle, ChartCard, ChartTooltip, shortDate, useReducedMotion } from './chart-utils'
export default function TrafficChart({ data, labels }: { data: AnalyticsDailyRow[]; labels: Record<string, string> }) {
  const reduced = useReducedMotion()
  return <ChartCard title={labels.trafficTitle} description={labels.trafficDesc}><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top:5,right:8,bottom:0,left:-18 }} accessibilityLayer><CartesianGrid stroke="#ffffff12" vertical={false}/><XAxis dataKey="date" tickFormatter={shortDate} tick={axisStyle} stroke="#ffffff20"/><YAxis domain={[0,'auto']} allowDecimals={false} tick={axisStyle} stroke="#ffffff20"/><Tooltip content={<ChartTooltip/>}/><Legend wrapperStyle={{fontSize:12}}/><Line name={labels.uv} dataKey="uv" stroke="#60a5fa" strokeWidth={2.5} dot={{r:2}} activeDot={{r:5}} isAnimationActive={!reduced}/><Line name={labels.anonymousUv} dataKey="anonymousUv" stroke="#22d3ee" strokeDasharray="2 4" strokeWidth={2.5} dot={{r:2}} activeDot={{r:5}} isAnimationActive={!reduced}/><Line name={labels.pv} dataKey="pv" stroke="#c084fc" strokeDasharray="7 5" strokeWidth={2.5} dot={{r:3,strokeWidth:2,fill:'#111827'}} activeDot={{r:5}} isAnimationActive={!reduced}/></LineChart></ResponsiveContainer></ChartCard>
}
