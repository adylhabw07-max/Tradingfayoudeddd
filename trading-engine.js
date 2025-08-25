/**
 * محرك التداول الذكي - Smart Trading Engine
 * يدمج جميع المكونات: جلب البيانات، التحليل الفني، بوابة الجودة
 */

class SmartTradingEngine {
    constructor() {
        console.log("[SmartTradingEngine] Initializing...");
        // تهيئة المكونات الأساسية
        this.dataFetcher = new DataFetcher();
        this.technicalAnalysis = new TechnicalAnalysis();
        this.qualityGate = new QualityGate();
        
        // إعدادات المحرك
        this.config = {
            // الأزواج المدعومة
            supportedPairs: [
                \"EUR/USD\", \"GBP/USD\", \"USD/JPY\", \"AUD/USD\", \"USD/CAD\",
                \"USD/CHF\", \"NZD/USD\", \"EUR/GBP\", \"EUR/JPY\", \"GBP/JPY\",
                \"AUD/JPY\", \"CAD/JPY\", \"CHF/JPY\", \"EUR/AUD\", \"GBP/AUD\",
                \"BTC/USD\", \"ETH/USD\" // Added crypto pairs
            ],
            
            // الفترات الزمنية المدعومة
            supportedIntervals: [\"1min\", \"5min\", \"15min\", \"30min\", \"1h\", \"4h\", \"1day\"],
            
            // الحد الأدنى لعدد الشموع المطلوبة للتحليل
            minCandles: 50,
            
            // فترة التحديث التلقائي (بالميلي ثانية)
            autoUpdateInterval: 300000, // 5 دقائق
            
            // تفعيل التحديث التلقائي
            autoUpdateEnabled: false,
            
            // الحد الأقصى لعدد الإشارات المحفوظة
            maxStoredSignals: 100
        };
        
        // حالة المحرك
        this.state = {
            isRunning: false,
            currentPair: null,
            currentInterval: null,
            lastUpdate: null,
            lastAnalysis: null,
            activeSignals: [],
            errors: []
        };
        
        // معرف التحديث التلقائي
        this.autoUpdateTimer = null;
        
        // مستمعي الأحداث
        this.eventListeners = {
            \"signal\": [],
            \"analysis\": [],
            \"error\": [],
            \"update\": []
        };
        
        console.log("تم تهيئة محرك التداول الذكي بنجاح");
    }
    
    /**
     * بدء تشغيل المحرك
     * @param {string} pair - زوج العملات
     * @param {string} interval - الفترة الزمنية
     * @param {Object} options - خيارات إضافية
     */
    async start(pair, interval = \"5min\", options = {}) {
        console.log(`[SmartTradingEngine] Starting for ${pair} - ${interval} with options:`, options);
        try {
            // التحقق من صحة المدخلات
            if (!this.config.supportedPairs.includes(pair)) {
                throw new Error(`زوج العملات غير مدعوم: ${pair}`);
            }
            
            if (!this.config.supportedIntervals.includes(interval)) {
                throw new Error(`الفترة الزمنية غير مدعومة: ${interval}`);
            }
            
            // تحديث حالة المحرك
            this.state.isRunning = true;
            this.state.currentPair = pair;
            this.state.currentInterval = interval;
            this.state.errors = [];
            
            // دمج الخيارات مع الإعدادات الافتراضية
            const mergedOptions = {
                outputsize: 100,
                enableAutoUpdate: false,
                ...options
            };
            
            // تحديث إعدادات بوابة الجودة إذا تم توفيرها
            if (options.qualityGateConfig) {
                this.qualityGate.updateConfig(options.qualityGateConfig);
            }
            
            // تحديث مفاتيح API إذا تم توفيرها
            if (options.apiKeys) {
                this.dataFetcher.updateApiKeys(options.apiKeys);
            }
            
            // إجراء التحليل الأولي
            console.log("[SmartTradingEngine] Performing initial analysis...");
            await this.performAnalysis(pair, interval, mergedOptions.outputsize);
            
            // تفعيل التحديث التلقائي إذا كان مطلوباً
            if (mergedOptions.enableAutoUpdate) {
                this.enableAutoUpdate();
            }
            
            this.emit(\"update\", {
                type: \"engine_started\",
                pair: pair,
                interval: interval,
                timestamp: new Date().toISOString()
            });
            
            console.log(`[SmartTradingEngine] Engine started successfully for ${pair}`);
            
        } catch (error) {
            this.handleError(\"start\", error);
            throw error; // Re-throw to be caught by UI
        }
    }
    
    /**
     * إيقاف تشغيل المحرك
     */
    stop() {
        console.log("[SmartTradingEngine] Stopping engine...");
        
        this.state.isRunning = false;
        this.disableAutoUpdate();
        
        this.emit(\"update\", {
            type: \"engine_stopped\",
            timestamp: new Date().toISOString()
        });
        
        console.log("تم إيقاف المحرك بنجاح");
    }
    
    /**
     * إجراء تحليل شامل
     * @param {string} pair - زوج العملات
     * @param {string} interval - الفترة الزمنية
     * @param {number} outputsize - عدد الشموع
     */
    async performAnalysis(pair, interval, outputsize = 100) {
        console.log(`[SmartTradingEngine] Performing analysis for ${pair} - ${interval}`);
        try {
            // 1. جلب البيانات التاريخية
            console.log("[SmartTradingEngine] Fetching historical data...");
            const historicalData = await this.dataFetcher.fetchHistoricalData(pair, interval, outputsize);
            
            if (!historicalData || !historicalData.values || historicalData.values.length < this.config.minCandles) {
                throw new Error(`البيانات غير كافية للتحليل. مطلوب ${this.config.minCandles} شمعة على الأقل`);
            }
            console.log(`[SmartTradingEngine] Fetched ${historicalData.values.length} candles.`);
            
            // تحويل البيانات إلى تنسيق الشموع
            const candles = this.convertToCandles(historicalData.values);
            
            // 2. إجراء التحليل الفني
            console.log("[SmartTradingEngine] Performing technical analysis...");
            const analysis = this.technicalAnalysis.analyzeData(candles);
            const indicators = this.technicalAnalysis.getLatestIndicators(analysis);
            
            // 3. تحديد الاتجاه العام
            const trend = this.technicalAnalysis.determineTrend(indicators);
            
            // 4. توليد الإشارات المحتملة
            console.log("[SmartTradingEngine] Generating potential signals...");
            const potentialSignals = this.generateSignals(indicators, trend, candles);
            
            // 5. تصفية الإشارات عبر بوابة الجودة
            console.log("[SmartTradingEngine] Evaluating signals with Quality Gate...");
            const evaluatedSignals = [];
            for (const signal of potentialSignals) {
                const evaluation = this.qualityGate.evaluateSignal(signal, indicators, candles);
                evaluatedSignals.push(evaluation);
            }
            
            // 6. الاحتفاظ بالإشارات المعتمدة فقط
            const approvedSignals = evaluatedSignals.filter(eval => eval.approved);
            console.log(`[SmartTradingEngine] ${approvedSignals.length} approved signals out of ${potentialSignals.length} potential.`);
            
            // 7. تحديث حالة المحرك
            this.state.lastUpdate = new Date().toISOString();
            this.state.lastAnalysis = {
                pair: pair,
                interval: interval,
                dataSource: historicalData.source,
                candlesCount: candles.length,
                indicators: indicators,
                trend: trend,
                potentialSignals: potentialSignals.length,
                approvedSignals: approvedSignals.length,
                evaluations: evaluatedSignals,
                timestamp: this.state.lastUpdate,
                candles: candles // Include candles for chart
            };
            
            // 8. إضافة الإشارات المعتمدة إلى القائمة النشطة
            approvedSignals.forEach(evaluation => {
                this.state.activeSignals.push({
                    ...evaluation.signal,
                    confidence: evaluation.confidence,
                    strength: evaluation.strength,
                    timestamp: evaluation.timestamp,
                    pair: pair,
                    interval: interval
                });
            });
            
            // الاحتفاظ بآخر الإشارات فقط
            if (this.state.activeSignals.length > this.config.maxStoredSignals) {
                this.state.activeSignals = this.state.activeSignals.slice(-this.config.maxStoredSignals);
            }
            
            // 9. إرسال الأحداث
            this.emit(\"analysis\", this.state.lastAnalysis);
            
            if (approvedSignals.length > 0) {
                approvedSignals.forEach(evaluation => {
                    this.emit(\"signal\", evaluation);
                });
            }
            
            console.log(`تم إكمال التحليل: ${approvedSignals.length} إشارة معتمدة من أصل ${potentialSignals.length}`);
            
            return this.state.lastAnalysis;
            
        } catch (error) {
            this.handleError(\"performAnalysis\", error);
            throw error; // Re-throw to be caught by UI
        }
    }
    
    /**
     * توليد الإشارات المحتملة
     * @param {Object} indicators - المؤشرات الفنية
     * @param {string} trend - الاتجاه العام
     * @param {Array} candles - بيانات الشموع
     * @returns {Array} الإشارات المحتملة
     */
    generateSignals(indicators, trend, candles) {
        const signals = [];
        const currentPrice = candles.length > 0 ? candles[candles.length - 1].close : null;
        if (currentPrice === null) return signals; // No price, no signals
        
        // إشارة RSI
        if (indicators.rsi !== undefined) {
            if (indicators.rsi <= 30) {
                signals.push({
                    type: \"RSI_OVERSOLD\",
                    direction: \"buy\",
                    price: currentPrice,
                    reason: `RSI في منطقة التشبع البيعي: ${indicators.rsi.toFixed(2)}`,
                    source: \"RSI\",
                    priority: \"high\"
                });
            } else if (indicators.rsi >= 70) {
                signals.push({
                    type: \"RSI_OVERBOUGHT\",
                    direction: \"sell\",
                    price: currentPrice,
                    reason: `RSI في منطقة التشبع الشرائي: ${indicators.rsi.toFixed(2)}`,
                    source: \"RSI\",
                    priority: \"high\"
                });
            }
        }
        
        // إشارة MACD
        if (indicators.macdHistogram !== undefined && indicators.macdLine !== undefined && indicators.macdSignal !== undefined) {
            if (indicators.macdHistogram > 0 && indicators.macdLine > indicators.macdSignal) {
                signals.push({
                    type: \"MACD_BULLISH\",
                    direction: \"buy\",
                    price: currentPrice,
                    reason: `MACD صعودي: Histogram = ${indicators.macdHistogram.toFixed(6)}`,
                    source: \"MACD\",
                    priority: \"medium\"
                });
            } else if (indicators.macdHistogram < 0 && indicators.macdLine < indicators.macdSignal) {
                signals.push({
                    type: \"MACD_BEARISH\",
                    direction: \"sell\",
                    price: currentPrice,
                    reason: `MACD هبوطي: Histogram = ${indicators.macdHistogram.toFixed(6)}`,
                    source: \"MACD\",
                    priority: \"medium\"
                });
            }
        }
        
        // إشارة Stochastic
        if (indicators.stochasticK !== undefined && indicators.stochasticD !== undefined) {
            if (indicators.stochasticK <= 20 && indicators.stochasticD <= 20) {
                signals.push({
                    type: \"STOCH_OVERSOLD\",
                    direction: \"buy\",
                    price: currentPrice,
                    reason: `Stochastic في منطقة التشبع البيعي: K=${indicators.stochasticK.toFixed(2)}, D=${indicators.stochasticD.toFixed(2)}`,
                    source: \"Stochastic\",
                    priority: \"medium\"
                });
            } else if (indicators.stochasticK >= 80 && indicators.stochasticD >= 80) {
                signals.push({
                    type: \"STOCH_OVERBOUGHT\",
                    direction: \"sell\",
                    price: currentPrice,
                    reason: `Stochastic في منطقة التشبع الشرائي: K=${indicators.stochasticK.toFixed(2)}, D=${indicators.stochasticD.toFixed(2)}`,
                    source: \"Stochastic\",
                    priority: \"medium\"
                });
            }
        }
        
        // إشارة Bollinger Bands
        if (indicators.bbLower !== undefined && indicators.bbUpper !== undefined) {
            if (currentPrice <= indicators.bbLower) {
                signals.push({
                    type: \"BB_LOWER_TOUCH\",
                    direction: \"buy\",
                    price: currentPrice,
                    reason: `السعر لمس الحد الأدنى لـ Bollinger Bands: ${indicators.bbLower.toFixed(5)}`,
                    source: \"BollingerBands\",
                    priority: \"medium\"
                });
            } else if (currentPrice >= indicators.bbUpper) {
                signals.push({
                    type: \"BB_UPPER_TOUCH\",
                    direction: \"sell\",
                    price: currentPrice,
                    reason: `السعر لمس الحد الأعلى لـ Bollinger Bands: ${indicators.bbUpper.toFixed(5)}`,
                    source: \"BollingerBands\",
                    priority: \"medium\"
                });
            }
        }
        
        // إشارة المتوسطات المتحركة
        if (indicators.ema12 !== undefined && indicators.ema26 !== undefined && indicators.ema50 !== undefined) {
            if (indicators.ema12 > indicators.ema26 && currentPrice > indicators.ema50) {
                signals.push({
                    type: \"EMA_BULLISH\",
                    direction: \"buy\",
                    price: currentPrice,
                    reason: `المتوسطات المتحركة صعودية: EMA12 > EMA26 والسعر > EMA50`,
                    source: \"EMA\",
                    priority: \"low\"
                });
            } else if (indicators.ema12 < indicators.ema26 && currentPrice < indicators.ema50) {
                signals.push({
                    type: \"EMA_BEARISH\",
                    direction: \"sell\",
                    price: currentPrice,
                    reason: `المتوسطات المتحركة هبوطية: EMA12 < EMA26 والسعر < EMA50`,
                    source: \"EMA\",
                    priority: \"low\"
                });
            }
        }
        
        // إشارة مركبة (عدة مؤشرات)
        const bullishCount = signals.filter(s => s.direction === \"buy\").length;
        const bearishCount = signals.filter(s => s.direction === \"sell\").length;
        
        if (bullishCount >= 3) {
            signals.push({
                type: \"MULTI_BULLISH\",
                direction: \"buy\",
                price: currentPrice,
                reason: `إشارة صعودية مركبة من ${bullishCount} مؤشرات`,
                source: \"MultiIndicator\",
                priority: \"very_high\"
            });
        } else if (bearishCount >= 3) {
            signals.push({
                type: \"MULTI_BEARISH\",
                direction: \"sell\",
                price: currentPrice,
                reason: `إشارة هبوطية مركبة من ${bearishCount} مؤشرات`,
                source: \"MultiIndicator\",
                priority: \"very_high\"
            });
        }
        
        return signals;
    }
    
    /**
     * تحويل البيانات إلى تنسيق الشموع
     * @param {Array} values - قيم البيانات
     * @returns {Array} مصفوفة الشموع
     */
    convertToCandles(values) {
        return values.map(value => ({
            datetime: value.datetime,
            open: parseFloat(value.open),
            high: parseFloat(value.high),
            low: parseFloat(value.low),
            close: parseFloat(value.close),
            volume: parseInt(value.volume) || 0
        }));
    }
    
    /**
     * تفعيل التحديث التلقائي
     */
    enableAutoUpdate() {
        console.log("[SmartTradingEngine] Enabling auto update...");
        if (this.autoUpdateTimer) {
            clearInterval(this.autoUpdateTimer);
        }
        
        this.config.autoUpdateEnabled = true;
        
        this.autoUpdateTimer = setInterval(async () => {
            if (this.state.isRunning && this.state.currentPair && this.state.currentInterval) {
                try {
                    console.log("تحديث تلقائي للتحليل...");
                    await this.performAnalysis(this.state.currentPair, this.state.currentInterval);
                } catch (error) {
                    console.warn("خطأ في التحديث التلقائي:", error.message);
                    this.handleError(\"autoUpdate\", error);
                }
            }
        }, this.config.autoUpdateInterval);
        
        console.log(`تم تفعيل التحديث التلقائي كل ${this.config.autoUpdateInterval / 1000} ثانية`);
    }
    
    /**
     * إلغاء التحديث التلقائي
     */
    disableAutoUpdate() {
        console.log("[SmartTradingEngine] Disabling auto update...");
        if (this.autoUpdateTimer) {
            clearInterval(this.autoUpdateTimer);
            this.autoUpdateTimer = null;
        }
        
        this.config.autoUpdateEnabled = false;
        console.log("تم إلغاء التحديث التلقائي");
    }
    
    /**
     * الحصول على حالة المحرك
     * @returns {Object} حالة المحرك
     */
    getStatus() {
        return {
            ...this.state,
            config: this.config,
            dataFetcherStats: this.dataFetcher.getUsageStats(),
            qualityGateStats: this.qualityGate.getStats()
        };
    }
    
    /**
     * الحصول على الإشارات النشطة
     * @param {number} limit - عدد الإشارات المطلوبة
     * @returns {Array} الإشارات النشطة
     */
    getActiveSignals(limit = 10) {
        return this.state.activeSignals.slice(-limit).reverse();
    }
    
    /**
     * مسح الإشارات النشطة
     */
    clearActiveSignals() {
        this.state.activeSignals = [];
        this.qualityGate.resetStats();
        console.log("تم مسح الإشارات النشطة وإحصائيات بوابة الجودة.");
    }

    /**
     * تسجيل مستمع حدث
     * @param {string} eventName - اسم الحدث
     * @param {Function} listener - دالة المستمع
     */
    on(eventName, listener) {
        if (!this.eventListeners[eventName]) {
            this.eventListeners[eventName] = [];
        }
        this.eventListeners[eventName].push(listener);
    }

    /**
     * إزالة مستمع حدث
     * @param {string} eventName - اسم الحدث
     * @param {Function} listener - دالة المستمع
     */
    off(eventName, listener) {
        if (!this.eventListeners[eventName]) {
            return;
        }
        this.eventListeners[eventName] = this.eventListeners[eventName].filter(l => l !== listener);
    }

    /**
     * إطلاق حدث
     * @param {string} eventName - اسم الحدث
     * @param {any} data - البيانات المرتبطة بالحدث
     */
    emit(eventName, data) {
        if (this.eventListeners[eventName]) {
            this.eventListeners[eventName].forEach(listener => {
                try {
                    listener(data);
                } catch (e) {
                    console.error(`Error in event listener for ${eventName}:`, e);
                }
            });
        }
    }

    /**
     * معالجة الأخطاء وتسجيلها
     * @param {string} context - سياق الخطأ (مثال: 'start', 'performAnalysis')
     * @param {Error} error - كائن الخطأ
     */
    handleError(context, error) {
        console.error(`[SmartTradingEngine] Error in ${context} context:`, error);
        this.state.errors.push({ context, message: error.message, timestamp: new Date().toISOString() });
        this.emit(\"error\", { context, message: error.message, errorObject: error });
    }
}

// تصدير الكلاس للاستخدام
if (typeof module !== \"undefined\" && module.exports) {
    module.exports = SmartTradingEngine;
} else {
    window.SmartTradingEngine = SmartTradingEngine;
}


