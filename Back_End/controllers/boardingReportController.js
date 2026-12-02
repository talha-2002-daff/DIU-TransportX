
const mongoose = require("mongoose");
const Boarding = require("../models/Boarding");
const Bus = require("../models/Bus");

function getDateRange(date) {
    return {
        startDate: new Date(`${date}T00:00:00.000+06:00`),
        endDate: new Date(`${date}T23:59:59.999+06:00`)
    };
}

function getTodayDate() {
    return new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Dhaka"
    });
}

async function getBoardingRecords(req, res) {
    try {
        const { search, busId, date } = req.query;
        const filter = {};

        if (busId) {
            if (!mongoose.Types.ObjectId.isValid(busId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid bus ID"
                });
            }

            filter.bus = busId;
        }

        if (date) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
                return res.status(400).json({
                    success: false,
                    message: "Date must use YYYY-MM-DD format"
                });
            }

            const { startDate, endDate } = getDateRange(date);

            filter.boardedAt = {
                $gte: startDate,
                $lte: endDate
            };
        }

        let records = await Boarding.find(filter)
            .populate("student", "name email studentId")
            .populate("passenger", "name email studentId")
            .populate("bus", "busNumber busName")
            .sort({ boardedAt: -1 })
            .lean();

        records = records.map(function (record) {
            const student = record.student || record.passenger;

            return {
                ...record,
                student,
                passengerName: student?.name || "Unknown",
                studentId: student?.studentId || "N/A",
                passengerType: record.passengerType || "student",
                busNumber: record.bus?.busNumber || "Unknown"
            };
        });

        if (search) {
            const keyword = search.trim().toLowerCase();

            records = records.filter(function (record) {
                return (
                    record.passengerName.toLowerCase().includes(keyword) ||
                    record.studentId.toLowerCase().includes(keyword) ||
                    record.student?.email?.toLowerCase().includes(keyword)
                );
            });
        }

        return res.status(200).json({
            success: true,
            totalRecords: records.length,
            records
        });

    } catch (error) {
        console.error("Boarding records error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve boarding records",
            error: error.message
        });
    }
}

async function getBusOccupancy(req, res) {
    try {
        const date = req.query.date || getTodayDate();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({
                success: false,
                message: "Date must use YYYY-MM-DD format"
            });
        }

        const { startDate, endDate } = getDateRange(date);

        const buses = await Bus.find({ isActive: true })
            .select("busNumber busName totalSeats reservedSeats")
            .lean();

        const occupancy = await Boarding.aggregate([
            {
                $match: {
                    boardedAt: {
                        $gte: startDate,
                        $lte: endDate
                    }
                }
            },
            {
                $group: {
                    _id: "$bus",
                    studentOccupancy: {
                        $sum: {
                            $cond: [
                                {
                                    $or: [
                                        { $eq: ["$passengerType", "student"] },
                                        { $eq: ["$passengerType", null] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    }
                }
            }
        ]);

        const occupancyMap = new Map(
            occupancy.map(function (item) {
                return [String(item._id), item.studentOccupancy];
            })
        );

        const records = buses.map(function (bus) {
            const studentCapacity = bus.totalSeats - bus.reservedSeats;
            const studentOccupancy = occupancyMap.get(String(bus._id)) || 0;
            const availableStudentSeats = Math.max(
                0,
                studentCapacity - studentOccupancy
            );

            return {
                busId: bus._id,
                busNumber: bus.busNumber,
                busName: bus.busName,
                totalSeats: bus.totalSeats,
                reservedSeats: bus.reservedSeats,
                studentCapacity,
                studentOccupancy,
                availableStudentSeats,
                occupancyPercentage: studentCapacity > 0
                    ? Math.round((studentOccupancy / studentCapacity) * 100)
                    : 0
            };
        });

        return res.status(200).json({
            success: true,
            date,
            totalBuses: records.length,
            records
        });

    } catch (error) {
        console.error("Bus occupancy error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve bus occupancy",
            error: error.message
        });
    }
}

async function getAdminStatistics(req, res) {
    try {
        const date = req.query.date || getTodayDate();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({
                success: false,
                message: "Date must use YYYY-MM-DD format"
            });
        }

        const { startDate, endDate } = getDateRange(date);

        const [buses, boardingStats] = await Promise.all([
            Bus.find({ isActive: true })
                .select("busNumber busName")
                .lean(),

            Boarding.aggregate([
                {
                    $match: {
                        boardedAt: {
                            $gte: startDate,
                            $lte: endDate
                        }
                    }
                },
                {
                    $group: {
                        _id: "$bus",
                        totalBoardings: {
                            $sum: {
                                $cond: [
                                    {
                                        $or: [
                                            { $eq: ["$passengerType", "student"] },
                                            { $eq: ["$passengerType", null] }
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        }
                    }
                }
            ])
        ]);

        const boardingMap = new Map(
            boardingStats.map(function (item) {
                return [String(item._id), item.totalBoardings];
            })
        );

        const busWiseStatistics = buses.map(function (bus) {
            return {
                busId: bus._id,
                busNumber: bus.busNumber,
                busName: bus.busName,
                totalBoardings: boardingMap.get(String(bus._id)) || 0
            };
        });

        busWiseStatistics.sort(function (a, b) {
            return b.totalBoardings - a.totalBoardings;
        });

        const totalBoardings = busWiseStatistics.reduce(
            function (total, bus) {
                return total + bus.totalBoardings;
            },
            0
        );

        const mostUsedBus = busWiseStatistics.length > 0 &&
            busWiseStatistics[0].totalBoardings > 0
            ? busWiseStatistics[0]
            : null;

        return res.status(200).json({
            success: true,
            date,
            summary: {
                totalBoardings,
                totalActiveBuses: buses.length,
                busesWithBoardings: busWiseStatistics.filter(
                    function (bus) {
                        return bus.totalBoardings > 0;
                    }
                ).length,
                mostUsedBus
            },
            busWiseStatistics
        });

    } catch (error) {
        console.error("Admin statistics error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve admin statistics",
            error: error.message
        });
    }
}

module.exports = {
    getBoardingRecords,
    getBusOccupancy,
    getAdminStatistics
};
