/**
 * Posture History Module
 * ======================
 * จัดการประวัติการวิเคราะห์ท่านั่งด้วย localStorage
 */

class PostureHistory {
    constructor() {
        this.storageKey = 'ergonomics_posture_history';
        this.maxRecords = 500; // จำกัดจำนวน records
    }

    /**
     * บันทึกผลการวิเคราะห์
     */
    save(analysis, viewMode = 'side') {
        const record = {
            id: this.generateId(),
            timestamp: new Date().toISOString(),
            viewMode: viewMode,
            status: analysis.status,
            message: analysis.message,
            rulaScore: analysis.rulaScore?.score || 1,
            details: analysis.details || {},
            issues: analysis.issues || [],
            recommendations: analysis.recommendations || []
        };

        const records = this.getAll();
        records.unshift(record); // เพิ่มใหม่ที่หน้าสุด

        // จำกัดจำนวน
        if (records.length > this.maxRecords) {
            records.splice(this.maxRecords);
        }

        localStorage.setItem(this.storageKey, JSON.stringify(records));
        return record;
    }

    /**
     * ดึงประวัติทั้งหมด
     */
    getAll() {
        try {
            const data = localStorage.getItem(this.storageKey);
            return data ? JSON.parse(data) : [];
        } catch (e) {
            console.error('Error reading history:', e);
            return [];
        }
    }

    /**
     * ดึงประวัติล่าสุด N รายการ
     */
    getRecent(count = 10) {
        return this.getAll().slice(0, count);
    }

    /**
     * ดึงประวัติตาม view mode
     */
    getByViewMode(viewMode) {
        return this.getAll().filter(r => r.viewMode === viewMode);
    }

    /**
     * ดึงประวัติวันนี้
     */
    getToday() {
        const today = new Date().toDateString();
        return this.getAll().filter(r =>
            new Date(r.timestamp).toDateString() === today
        );
    }

    /**
     * ดึงประวัติสัปดาห์นี้
     */
    getThisWeek() {
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return this.getAll().filter(r =>
            new Date(r.timestamp) >= weekAgo
        );
    }

    /**
     * คำนวณสถิติ
     */
    getStatistics(records = null) {
        const data = records || this.getAll();

        if (data.length === 0) {
            return {
                total: 0,
                good: 0,
                warning: 0,
                bad: 0,
                goodPercentage: 0,
                warningPercentage: 0,
                badPercentage: 0,
                avgRulaScore: 0,
                trend: 'neutral'
            };
        }

        const good = data.filter(r => r.status === 'good').length;
        const warning = data.filter(r => r.status === 'warning').length;
        const bad = data.filter(r => r.status === 'bad').length;
        const total = data.length;
        const avgRula = data.reduce((sum, r) => sum + (r.rulaScore || 1), 0) / total;

        // คำนวณ trend
        let trend = 'neutral';
        if (data.length >= 10) {
            const recent = data.slice(0, 5);
            const older = data.slice(5, 10);
            const recentAvg = recent.reduce((s, r) => s + (r.rulaScore || 1), 0) / 5;
            const olderAvg = older.reduce((s, r) => s + (r.rulaScore || 1), 0) / 5;

            if (recentAvg < olderAvg - 0.5) trend = 'improving';
            else if (recentAvg > olderAvg + 0.5) trend = 'worsening';
        }

        return {
            total,
            good,
            warning,
            bad,
            goodPercentage: Math.round((good / total) * 100),
            warningPercentage: Math.round((warning / total) * 100),
            badPercentage: Math.round((bad / total) * 100),
            avgRulaScore: Math.round(avgRula * 10) / 10,
            trend
        };
    }

    /**
     * ดึง daily summary
     */
    getDailySummary(days = 7) {
        const records = this.getAll();
        const summary = [];

        for (let i = 0; i < days; i++) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toDateString();

            const dayRecords = records.filter(r =>
                new Date(r.timestamp).toDateString() === dateStr
            );

            summary.push({
                date: date.toISOString().split('T')[0],
                dateLabel: this.formatDateLabel(date),
                ...this.getStatistics(dayRecords)
            });
        }

        return summary.reverse(); // เก่าสุดก่อน
    }

    /**
     * ล้างประวัติทั้งหมด
     */
    clear() {
        localStorage.removeItem(this.storageKey);
    }

    /**
     * ลบ record ตาม id
     */
    delete(id) {
        const records = this.getAll().filter(r => r.id !== id);
        localStorage.setItem(this.storageKey, JSON.stringify(records));
    }

    // Helpers
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    formatDateLabel(date) {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        if (date.toDateString() === today.toDateString()) return 'วันนี้';
        if (date.toDateString() === yesterday.toDateString()) return 'เมื่อวาน';

        const days = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
        return `${days[date.getDay()]} ${date.getDate()}/${date.getMonth() + 1}`;
    }

    formatTimestamp(timestamp) {
        const date = new Date(timestamp);
        const time = date.toLocaleTimeString('th-TH', {
            hour: '2-digit',
            minute: '2-digit'
        });
        return `${this.formatDateLabel(date)} ${time}`;
    }
}

// Export
window.PostureHistory = PostureHistory;
