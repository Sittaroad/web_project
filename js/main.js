/**
 * Main JavaScript Utilities
 * ==========================
 */

/**
 * Camera Manager - จัดการการเข้าถึงกล้อง
 */
class CameraManager {
    constructor(videoElement) {
        this.video = videoElement;
        this.stream = null;
    }

    /**
     * เริ่ม camera stream
     */
    async start() {
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                },
                audio: false
            });
            this.video.srcObject = this.stream;
            await this.video.play();
            return true;
        } catch (error) {
            console.error('Camera error:', error);
            throw new Error(this.getErrorMessage(error));
        }
    }

    /**
     * หยุด camera stream
     */
    stop() {
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
            this.video.srcObject = null;
        }
    }

    /**
     * ถ่ายภาพจาก video
     */
    captureFrame(canvas) {
        const ctx = canvas.getContext('2d');
        canvas.width = this.video.videoWidth;
        canvas.height = this.video.videoHeight;
        ctx.drawImage(this.video, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.9);
    }

    /**
     * แปลง error เป็นข้อความภาษาไทย
     */
    getErrorMessage(error) {
        if (error.name === 'NotAllowedError') {
            return 'กรุณาอนุญาตการเข้าถึงกล้อง';
        } else if (error.name === 'NotFoundError') {
            return 'ไม่พบกล้องในอุปกรณ์';
        } else if (error.name === 'NotReadableError') {
            return 'กล้องถูกใช้งานโดยแอปอื่น';
        }
        return 'เกิดข้อผิดพลาดในการเข้าถึงกล้อง';
    }

    /**
     * ตรวจสอบว่ากล้องกำลังทำงานอยู่
     */
    isActive() {
        return this.stream !== null && this.stream.active;
    }
}

/**
 * แสดง notification
 */
function showNotification(message, type = 'info') {
    // สร้าง notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
        <span>${message}</span>
    `;

    // เพิ่ม styles ถ้ายังไม่มี
    if (!document.querySelector('#notification-styles')) {
        const style = document.createElement('style');
        style.id = 'notification-styles';
        style.textContent = `
            .notification {
                position: fixed;
                top: 100px;
                right: 20px;
                padding: 1rem 1.5rem;
                border-radius: 0.5rem;
                background: rgba(255, 255, 255, 0.1);
                backdrop-filter: blur(20px);
                border: 1px solid rgba(255, 255, 255, 0.2);
                color: white;
                display: flex;
                align-items: center;
                gap: 0.5rem;
                z-index: 9999;
                animation: slideIn 0.3s ease, fadeOut 0.3s ease 2.7s;
            }
            .notification-success { border-color: #10b981; }
            .notification-error { border-color: #ef4444; }
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes fadeOut {
                to { opacity: 0; transform: translateX(100%); }
            }
        `;
        document.head.appendChild(style);
    }

    document.body.appendChild(notification);

    // ลบ notification หลัง 3 วินาที
    setTimeout(() => notification.remove(), 3000);
}

// Export for use
window.CameraManager = CameraManager;
window.showNotification = showNotification;
