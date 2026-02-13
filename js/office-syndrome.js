/**
 * Office Syndrome Risk Assessment Module
 * =======================================
 * ประเมินความเสี่ยงในการเป็น Office Syndrome
 */

class OfficeSyndromeRisk {
    constructor(history = null) {
        this.history = history || new PostureHistory();
        this.apiUrl = 'http://localhost:8001';

        // Risk level thresholds
        this.thresholds = {
            low: { max: 25, color: '#10b981', label: 'ต่ำ', icon: 'fa-shield-check' },
            medium: { max: 50, color: '#f59e0b', label: 'ปานกลาง', icon: 'fa-triangle-exclamation' },
            high: { max: 75, color: '#f97316', label: 'สูง', icon: 'fa-exclamation-circle' },
            very_high: { max: 100, color: '#ef4444', label: 'สูงมาก', icon: 'fa-skull-crossbones' }
        };

        // Office Syndrome symptoms info
        this.symptoms = [
            { name: 'ปวดคอ', icon: 'fa-head-side-cough', related: ['headForward', 'neckFlexion'] },
            { name: 'ปวดหลัง', icon: 'fa-person-walking-with-cane', related: ['spineAlignment', 'trunkFlexion'] },
            { name: 'ปวดไหล่', icon: 'fa-person', related: ['shoulderTilt', 'shoulderHunch'] },
            { name: 'ปวดข้อมือ', icon: 'fa-hand', related: ['elbowAngle'] },
            { name: 'ตาล้า', icon: 'fa-eye', related: ['headForward'] },
            { name: 'ปวดศีรษะ', icon: 'fa-head-side-virus', related: ['headForward', 'neckFlexion'] }
        ];
    }

    /**
     * ประเมินความเสี่ยงจากประวัติ
     */
    async assessRisk(useApi = false) {
        const records = this.history.getThisWeek();

        if (records.length === 0) {
            return {
                risk_level: 'unknown',
                risk_score: 0,
                factors: {},
                recommendations: ['ยังไม่มีข้อมูลเพียงพอในการประเมิน', 'กรุณาใช้งานระบบตรวจจับท่านั่งก่อน'],
                symptoms_risk: []
            };
        }

        // Use API or local calculation
        let result;
        if (useApi) {
            try {
                result = await this.assessViaApi(records);
            } catch (e) {
                console.warn('API error, using local calculation:', e);
                result = this.assessLocally(records);
            }
        } else {
            result = this.assessLocally(records);
        }

        // Add symptoms risk
        result.symptoms_risk = this.assessSymptomRisk(records);

        return result;
    }

    /**
     * ประเมินผ่าน API
     */
    async assessViaApi(records) {
        const apiRecords = records.map(r => ({
            timestamp: r.timestamp,
            view_mode: r.viewMode,
            status: r.status,
            rula_score: r.rulaScore || 1,
            details: r.details || {}
        }));

        const response = await fetch(`${this.apiUrl}/api/office-syndrome-risk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ records: apiRecords })
        });

        if (!response.ok) {
            throw new Error('API request failed');
        }

        return await response.json();
    }

    /**
     * ประเมินแบบ local
     */
    assessLocally(records) {
        const total = records.length;
        const badCount = records.filter(r => r.status === 'bad').length;
        const warningCount = records.filter(r => r.status === 'warning').length;
        const avgRula = records.reduce((s, r) => s + (r.rulaScore || 1), 0) / total;

        const badPercentage = (badCount / total) * 100;
        const warningPercentage = (warningCount / total) * 100;

        // Calculate risk score
        let riskScore = 0;
        riskScore += avgRula * 10;
        riskScore += badPercentage * 0.2;
        riskScore += warningPercentage * 0.1;
        riskScore = Math.min(100, riskScore);

        // Determine level
        let riskLevel;
        if (riskScore < 25) riskLevel = 'low';
        else if (riskScore < 50) riskLevel = 'medium';
        else if (riskScore < 75) riskLevel = 'high';
        else riskLevel = 'very_high';

        // Recommendations
        const recommendations = this.generateRecommendations(riskLevel, avgRula, badPercentage);

        return {
            risk_level: riskLevel,
            risk_score: Math.round(riskScore * 10) / 10,
            factors: {
                avg_rula_score: Math.round(avgRula * 10) / 10,
                bad_posture_percentage: Math.round(badPercentage),
                warning_posture_percentage: Math.round(warningPercentage),
                total_records: total
            },
            recommendations
        };
    }

    /**
     * ประเมินความเสี่ยงอาการเฉพาะ
     */
    assessSymptomRisk(records) {
        const issueCount = {};

        // Count issues
        records.forEach(r => {
            if (r.issues) {
                r.issues.forEach(issue => {
                    issueCount[issue.type] = (issueCount[issue.type] || 0) + 1;
                });
            }
            if (r.details) {
                Object.keys(r.details).forEach(key => {
                    if (r.details[key]?.status === 'bad') {
                        issueCount[key] = (issueCount[key] || 0) + 1;
                    }
                });
            }
        });

        const total = records.length;

        return this.symptoms.map(symptom => {
            const relatedIssues = symptom.related.reduce((sum, issueType) => {
                return sum + (issueCount[issueType] || 0);
            }, 0);

            const riskLevel = relatedIssues / total;

            return {
                name: symptom.name,
                icon: symptom.icon,
                risk: riskLevel > 0.3 ? 'high' : riskLevel > 0.1 ? 'medium' : 'low',
                percentage: Math.round(riskLevel * 100)
            };
        });
    }

    /**
     * สร้างคำแนะนำ
     */
    generateRecommendations(riskLevel, avgRula, badPercentage) {
        const recs = [];

        if (riskLevel === 'very_high') {
            recs.push('⚠️ ความเสี่ยงสูงมาก! ควรปรึกษาแพทย์หรือนักกายภาพบำบัด');
            recs.push('ปรับเปลี่ยนอุปกรณ์การทำงานทันที');
        }

        if (riskLevel === 'high' || riskLevel === 'very_high') {
            recs.push('ตั้งเตือนพักทุก 30 นาที');
            recs.push('ทำท่ายืดเหยียดคอ ไหล่ และหลัง');
            recs.push('ตรวจสอบความสูงของหน้าจอ โต๊ะ และเก้าอี้');
        }

        if (avgRula >= 4) {
            recs.push('ท่านั่งปัจจุบันต้องปรับปรุงเป็นเร่งด่วน');
        }

        if (badPercentage > 30) {
            recs.push('พยายามรักษาท่านั่งที่ถูกต้องให้มากขึ้น');
        }

        if (riskLevel === 'medium') {
            recs.push('ฝึกสังเกตท่านั่งของตัวเองบ่อยขึ้น');
            recs.push('พักเปลี่ยนท่าทุก 45 นาที');
        }

        if (riskLevel === 'low') {
            recs.push('🎉 ยอดเยี่ยม! รักษาท่านั่งที่ดีไว้');
            recs.push('พักสายตาทุก 20 นาที (กฎ 20-20-20)');
        }

        // General tips
        if (recs.length < 3) {
            recs.push('ดื่มน้ำเพียงพอและเดินเล่นระหว่างวัน');
        }

        return recs;
    }

    /**
     * ดึง threshold info ตาม level
     */
    getThresholdInfo(level) {
        return this.thresholds[level] || this.thresholds.medium;
    }

    /**
     * แปลง risk level เป็นภาษาไทย
     */
    getRiskLabel(level) {
        const info = this.getThresholdInfo(level);
        return info.label;
    }

    /**
     * ดึงสีตาม risk level
     */
    getRiskColor(level) {
        const info = this.getThresholdInfo(level);
        return info.color;
    }
}

// Export
window.OfficeSyndromeRisk = OfficeSyndromeRisk;
