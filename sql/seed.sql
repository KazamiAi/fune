use mass_navigation;

insert into user_account(username, password_hash, display_name, role_type, created_at, last_login_at)
values
('oow', '123456', '值班驾驶员', 'OOW', now(), null),
('captain', '123456', '船长', 'CAPTAIN', now(), null),
('tech', '123456', '航海技术员', 'TECHNICIAN', now(), null);

insert into own_ship_status(longitude, latitude, heading, speed, rudder_angle, draft, updated_at)
values
(121.880000, 31.230000, 90.00, 14.50, 0.00, 8.20, now());

insert into target_ship(mmsi, name, ship_type, length, width, source_type)
values
('413000101', '海巡目标A', '货船', 180.00, 28.00, 'AIS'),
('413000202', '远洋目标B', '油船', 220.00, 36.00, 'Radar'),
('413000303', '近岸目标C', '拖轮', 42.00, 11.00, 'CV/LiDAR');

insert into target_ship_track(target_ship_id, longitude, latitude, heading, speed, recorded_at)
values
(1, 121.960000, 31.230000, 270.00, 13.50, date_sub(now(), interval 5 minute)),
(1, 121.940000, 31.230000, 270.00, 13.50, now()),
(2, 121.910000, 31.270000, 210.00, 11.00, date_sub(now(), interval 5 minute)),
(2, 121.900000, 31.250000, 210.00, 11.00, now()),
(3, 121.850000, 31.215000, 70.00, 8.00, date_sub(now(), interval 5 minute)),
(3, 121.865000, 31.220000, 70.00, 8.00, now());

insert into environment_object(name, object_type, longitude, latitude, water_depth, bridge_clearance, description)
values
('主航道西侧浅区', '浅滩', 121.805000, 31.285000, 7.00, null, '左舷近岸浅区'),
('主航道西北边缘', '浅滩', 121.835000, 31.258000, 9.50, null, '岸侧水深快速抬升'),
('主航道入口', '航道', 121.858000, 31.240000, 16.80, null, '中部航道起始段'),
('主航道中央A', '航道', 121.885000, 31.235000, 22.50, null, '航道中轴较深'),
('主航道中央B', '航道', 121.910000, 31.228000, 25.40, null, '航道中轴较深'),
('主航道中央C', '航道', 121.940000, 31.235000, 21.60, null, '航道保持安全吃水'),
('东侧缓坡A', '缓坡', 121.972000, 31.246000, 17.90, null, '向东逐步变浅'),
('东侧缓坡B', '缓坡', 121.998000, 31.262000, 13.80, null, '靠近航道外缘'),
('西南浅滩', '浅滩', 121.824000, 31.208000, 5.20, null, '低潮限制大吃水船接近'),
('南向过渡区', '缓坡', 121.860000, 31.200000, 11.60, null, '浅水向主航道过渡'),
('南部深槽', '深槽', 121.905000, 31.190000, 28.60, null, '局部深槽'),
('东南深槽', '深槽', 121.955000, 31.205000, 31.20, null, '局部最深区'),
('跨海桥梁A', '桥梁', 121.970000, 31.260000, null, 52.00, '需关注桥梁净空高度');

insert into sensor(name, sensor_type, install_position, status, last_calibration_at, last_maintenance_at)
values
('AIS接收机-01', 'AIS', '驾驶台设备柜', '正常', date_sub(now(), interval 3 day), date_sub(now(), interval 1 day)),
('X波段雷达-01', 'Radar', '桅杆顶部', '正常', date_sub(now(), interval 2 day), date_sub(now(), interval 1 day)),
('前向摄像头-01', 'Camera', '艏部', '需清洁', date_sub(now(), interval 7 day), date_sub(now(), interval 4 day)),
('舷侧LiDAR-01', 'LiDAR', '右舷中部', '正常', date_sub(now(), interval 5 day), date_sub(now(), interval 2 day)),
('电子海图ECDIS', 'ECDIS', '驾驶台', '正常', date_sub(now(), interval 10 day), date_sub(now(), interval 2 day));

insert into collision_risk(target_ship_id, dcpa, tcpa, risk_level, encounter_type, suggested_action, calculated_at)
values
(1, 0.10, 6.70, '紧迫危险', '对遇', '船长接管', now()),
(2, 0.75, 18.30, '高风险', '交叉相遇', '右转避让', now()),
(3, 1.80, 42.00, '低风险', '无明显冲突', '保持航向', now());
