create database if not exists mass_navigation default character set utf8mb4 collate utf8mb4_unicode_ci;
use mass_navigation;

drop table if exists decision_action;
drop table if exists prediction_snapshot;
drop table if exists oow_recommendation;
drop table if exists collision_risk;
drop table if exists sensor_maintenance;
drop table if exists sensor;
drop table if exists environment_object;
drop table if exists target_ship_track;
drop table if exists target_ship;
drop table if exists own_ship_status;
drop table if exists user_account;
drop table if exists scenario;

create table user_account (
    id int primary key auto_increment,
    username varchar(64) not null unique,
    password_hash varchar(255) not null,
    display_name varchar(64) not null,
    role_type varchar(32) not null,
    created_at datetime not null,
    last_login_at datetime
) engine=InnoDB default charset=utf8mb4;

create table scenario (
    id int primary key auto_increment,
    username varchar(64) not null,
    role_type varchar(32) not null,
    scenario_name varchar(128) not null,
    scene_json json not null,
    created_at datetime not null,
    index idx_scenario_user_time(username, created_at)
) engine=InnoDB default charset=utf8mb4;

create table own_ship_status (
    id int primary key auto_increment,
    longitude decimal(10, 6) not null,
    latitude decimal(10, 6) not null,
    heading decimal(6, 2) not null,
    speed decimal(6, 2) not null,
    rudder_angle decimal(6, 2) not null,
    draft decimal(6, 2) not null,
    updated_at datetime not null
) engine=InnoDB default charset=utf8mb4;

create table target_ship (
    id int primary key auto_increment,
    mmsi varchar(32) not null,
    name varchar(128) not null,
    ship_type varchar(64) not null,
    length decimal(8, 2) not null,
    width decimal(8, 2) not null,
    source_type varchar(64) not null
) engine=InnoDB default charset=utf8mb4;

create table target_ship_track (
    id int primary key auto_increment,
    target_ship_id int not null,
    longitude decimal(10, 6) not null,
    latitude decimal(10, 6) not null,
    heading decimal(6, 2) not null,
    speed decimal(6, 2) not null,
    recorded_at datetime not null,
    constraint fk_track_target foreign key (target_ship_id) references target_ship(id)
) engine=InnoDB default charset=utf8mb4;

create table environment_object (
    id int primary key auto_increment,
    name varchar(128) not null,
    object_type varchar(64) not null,
    longitude decimal(10, 6) not null,
    latitude decimal(10, 6) not null,
    water_depth decimal(8, 2),
    bridge_clearance decimal(8, 2),
    description varchar(512)
) engine=InnoDB default charset=utf8mb4;

create table sensor (
    id int primary key auto_increment,
    name varchar(128) not null,
    sensor_type varchar(64) not null,
    install_position varchar(128) not null,
    status varchar(64) not null,
    last_calibration_at datetime,
    last_maintenance_at datetime
) engine=InnoDB default charset=utf8mb4;

create table sensor_maintenance (
    id int primary key auto_increment,
    sensor_id int not null,
    maintenance_type varchar(64) not null,
    content varchar(512) not null,
    operator_name varchar(64) not null,
    created_at datetime not null,
    constraint fk_maintenance_sensor foreign key (sensor_id) references sensor(id)
) engine=InnoDB default charset=utf8mb4;

create table collision_risk (
    id int primary key auto_increment,
    target_ship_id int not null,
    dcpa decimal(8, 2) not null,
    tcpa decimal(8, 2) not null,
    risk_level varchar(64) not null,
    encounter_type varchar(64) not null,
    suggested_action varchar(128) not null,
    calculated_at datetime not null,
    constraint fk_risk_target foreign key (target_ship_id) references target_ship(id)
) engine=InnoDB default charset=utf8mb4;

create table oow_recommendation (
    id int primary key auto_increment,
    risk_id int not null,
    target_ship_id int not null,
    created_by varchar(64) not null,
    title varchar(128) not null,
    action_type varchar(64) not null,
    priority varchar(32) not null,
    status varchar(32) not null default 'SUBMITTED',
    heading_delta decimal(6, 2) not null default 0,
    speed_delta decimal(6, 2) not null default 0,
    horizon_minutes int not null default 20,
    step_seconds int not null default 60,
    advice_json json not null,
    base_scene_json json not null,
    created_at datetime not null,
    constraint fk_recommendation_risk foreign key (risk_id) references collision_risk(id),
    constraint fk_recommendation_target foreign key (target_ship_id) references target_ship(id)
) engine=InnoDB default charset=utf8mb4;

create table prediction_snapshot (
    id int primary key auto_increment,
    recommendation_id int not null,
    prediction_json json not null,
    generated_at datetime not null,
    constraint fk_prediction_recommendation foreign key (recommendation_id) references oow_recommendation(id)
) engine=InnoDB default charset=utf8mb4;

create table decision_action (
    id int primary key auto_increment,
    risk_id int not null,
    role_type varchar(64) not null,
    action_type varchar(64) not null,
    comment varchar(512),
    created_at datetime not null,
    constraint fk_decision_risk foreign key (risk_id) references collision_risk(id)
) engine=InnoDB default charset=utf8mb4;
